import { AcGePoint3d } from '../math/AcGePoint3d.js'
import { acgeClamp, FLOAT_TOL } from '../util/index.js'
import { AcGeShape3d } from './AcGeShape3d.js'

/**
 * Abstract base class for all 3d curves. Any class that is derived from this class represents
 * a 3d curve.
 */
export abstract class AcGeCurve3d extends AcGeShape3d {
  /**
   * Return true if its start point is identical to its end point. Otherwise, return false.
   */
  abstract get closed(): boolean

  /**
   * Start point of this curve. If the curve is closed, coordinates of start point will be equal to coordinates
   * of end point.
   */
  abstract get startPoint(): AcGePoint3d

  /**
   * End point of this curve. If the curve is closed, coordinates of start point will be equal to coordinates
   * of end point.
   */
  abstract get endPoint(): AcGePoint3d

  /**
   * Length of this curve.
   */
  abstract get length(): number

  /**
   * Return a deep-cloned copy of this curve.
   */
  abstract clone(): AcGeCurve3d

  /**
   * Sample a parametric 3d curve by coarse uniform samples plus chord-height
   * refinement, capped at `maxSegments` output points.
   *
   * Optional `seedParams` (e.g. unique NURBS knots) are merged into the
   * initial grid so sharp C0 joins are not skipped. Chord-height probes that
   * already meet the deviation do not consume the output budget — only kept
   * sample points do — with a separate safety limit on total evaluations.
   */
  protected static tessellateParametricCurve(
    startParam: number,
    endParam: number,
    evaluate: (t: number) => AcGePoint3d,
    options: {
      deviation: number
      minSegments: number
      maxSegments: number
      seedParams?: ReadonlyArray<number>
    }
  ): AcGePoint3d[] {
    const maxPoints = Math.max(2, Math.round(options.maxSegments))
    const minSegments = Math.max(1, Math.round(options.minSegments))
    const deviationSq =
      Math.max(0, options.deviation) * Math.max(0, options.deviation)
    const hasSeeds =
      options.seedParams != null && options.seedParams.length > 0
    // Without seeds, keep the historical evaluation budget so arcs/ellipses do
    // not pay more than before. With knot seeds, allow a few probes per kept
    // point so flat spans between corners do not starve curved spans.
    const maxEvals = hasSeeds ? maxPoints * 4 : maxPoints

    if (!Number.isFinite(startParam) || !Number.isFinite(endParam)) {
      return [evaluate(0)]
    }
    if (Math.abs(endParam - startParam) <= FLOAT_TOL) {
      return [evaluate(startParam)]
    }

    const minPoints = Math.min(maxPoints, Math.max(2, minSegments + 1))
    const coarseCount = Math.min(maxPoints, Math.max(minPoints, 8))
    let params = mergeParameterSets(
      uniformParameters(startParam, endParam, coarseCount),
      options.seedParams,
      startParam,
      endParam
    )
    if (params.length > maxPoints) {
      params = thinParameters(params, maxPoints)
    }
    const points: AcGePoint3d[] = []
    for (let i = 0; i < params.length; i++) {
      points.push(evaluate(params[i]))
    }
    let evalCount = points.length
    // Only re-check spans that are new or just split; flat spans that already
    // met deviation stay quiet on later passes.
    let activeSpans = new Uint8Array(Math.max(0, params.length - 1))
    activeSpans.fill(1)

    for (let pass = 0; pass < 8 && points.length < maxPoints; pass++) {
      const insertions: { index: number; t: number; point: AcGePoint3d }[] = []
      for (let i = 0; i < params.length - 1; i++) {
        if (!activeSpans[i]) continue
        if (points.length + insertions.length >= maxPoints) {
          break
        }
        if (evalCount >= maxEvals) {
          break
        }
        const midT = (params[i] + params[i + 1]) / 2
        const mid = evaluate(midT)
        evalCount++
        if (distSqPointToSegment3d(mid, points[i], points[i + 1]) > deviationSq) {
          insertions.push({ index: i, t: midT, point: mid })
        } else {
          activeSpans[i] = 0
        }
      }
      if (insertions.length === 0) {
        break
      }
      const merged = mergeParametricInsertions(params, points, insertions)
      const nextActive = new Uint8Array(Math.max(0, merged.params.length - 1))
      let ins = 0
      let outSpan = 0
      for (let i = 0; i < params.length - 1; i++) {
        if (ins < insertions.length && insertions[ins].index === i) {
          // Split span: both children need another chord-height check.
          nextActive[outSpan++] = 1
          nextActive[outSpan++] = 1
          ins++
        } else {
          nextActive[outSpan++] = activeSpans[i]
        }
      }
      params = merged.params
      activeSpans = nextActive
      points.length = 0
      for (let i = 0; i < merged.points.length; i++) {
        points.push(merged.points[i])
      }
    }

    return points
  }
}

function distSqPointToSegment3d(
  point: AcGePoint3d,
  a: AcGePoint3d,
  b: AcGePoint3d
): number {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const abz = b.z - a.z
  const apx = point.x - a.x
  const apy = point.y - a.y
  const apz = point.z - a.z
  const abLenSq = abx * abx + aby * aby + abz * abz
  if (abLenSq <= FLOAT_TOL * FLOAT_TOL) {
    return apx * apx + apy * apy + apz * apz
  }
  const t = acgeClamp((apx * abx + apy * aby + apz * abz) / abLenSq, 0, 1)
  const dx = apx - abx * t
  const dy = apy - aby * t
  const dz = apz - abz * t
  return dx * dx + dy * dy + dz * dz
}

function uniformParameters(
  start: number,
  end: number,
  count: number
): number[] {
  if (count <= 1) {
    return [start]
  }
  const params: number[] = []
  for (let i = 0; i < count; i++) {
    params.push(
      i === count - 1 ? end : start + ((end - start) * i) / (count - 1)
    )
  }
  return params
}

/**
 * Merge optional seed parameters into a sorted unique parameter list,
 * clamped to `[start, end]`.
 */
function mergeParameterSets(
  base: ReadonlyArray<number>,
  seeds: ReadonlyArray<number> | undefined,
  start: number,
  end: number
): number[] {
  if (seeds == null || seeds.length === 0) {
    return [...base]
  }
  const lo = Math.min(start, end)
  const hi = Math.max(start, end)
  const merged = [...base]
  for (let i = 0; i < seeds.length; i++) {
    const t = seeds[i]
    if (!Number.isFinite(t) || t < lo - FLOAT_TOL || t > hi + FLOAT_TOL) {
      continue
    }
    merged.push(acgeClamp(t, lo, hi))
  }
  merged.sort((a, b) => a - b)
  const unique: number[] = []
  for (let i = 0; i < merged.length; i++) {
    if (
      unique.length === 0 ||
      Math.abs(merged[i] - unique[unique.length - 1]) > FLOAT_TOL
    ) {
      unique.push(merged[i])
    }
  }
  if (unique.length === 0) {
    return [start, end]
  }
  if (Math.abs(unique[0] - start) > FLOAT_TOL) {
    unique.unshift(start)
  } else {
    unique[0] = start
  }
  if (Math.abs(unique[unique.length - 1] - end) > FLOAT_TOL) {
    unique.push(end)
  } else {
    unique[unique.length - 1] = end
  }
  return unique
}

/**
 * Keep endpoints and evenly subsample interior parameters when a seed set
 * exceeds the output budget.
 */
function thinParameters(params: ReadonlyArray<number>, maxPoints: number): number[] {
  if (params.length <= maxPoints) {
    return [...params]
  }
  if (maxPoints <= 2) {
    return [params[0], params[params.length - 1]]
  }
  const result: number[] = [params[0]]
  const interior = maxPoints - 2
  for (let i = 1; i <= interior; i++) {
    const index = Math.round((i * (params.length - 1)) / (interior + 1))
    const t = params[index]
    if (Math.abs(t - result[result.length - 1]) > FLOAT_TOL) {
      result.push(t)
    }
  }
  const end = params[params.length - 1]
  if (Math.abs(end - result[result.length - 1]) > FLOAT_TOL) {
    result.push(end)
  } else {
    result[result.length - 1] = end
  }
  return result
}

function mergeParametricInsertions(
  params: number[],
  points: AcGePoint3d[],
  insertions: { index: number; t: number; point: AcGePoint3d }[]
): { params: number[]; points: AcGePoint3d[] } {
  const nextParams: number[] = []
  const nextPoints: AcGePoint3d[] = []
  let ins = 0
  for (let i = 0; i < params.length; i++) {
    nextParams.push(params[i])
    nextPoints.push(points[i])
    while (ins < insertions.length && insertions[ins].index === i) {
      nextParams.push(insertions[ins].t)
      nextPoints.push(insertions[ins].point)
      ins++
    }
  }
  return { params: nextParams, points: nextPoints }
}
