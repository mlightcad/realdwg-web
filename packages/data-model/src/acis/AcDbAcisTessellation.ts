import type { AcDbAcisModel, AcDbAcisNode } from './AcDbAcisEntities.js'
import type {
  AcDbAcisConeParams,
  AcDbAcisEdge,
  AcDbAcisFace,
  AcDbAcisGeometry,
  AcDbAcisMesh,
  AcDbAcisPlaneParams,
  AcDbAcisTessellationOptions,
  AcDbAcisTriangleMesh,
  AcDbAcisVec3
} from './AcDbAcisGeometry.js'
import {
  acdbAcisEdgeParamBounds,
  acdbExtractAcisGeometry,
  acdbSampleAcisEllipseArc,
  acdbSampleAcisIntcurveSpline
} from './AcDbAcisGeometry.js'
import { AcDbAcisSabTag } from './AcDbAcisSab.js'
import {
  type AcDbAcisAffineTransform,
  acdbAcisBuildNodeTransforms,
  acdbAcisTransformIsIdentity
} from './AcDbAcisTransform.js'

type AcDbAcisVec2 = readonly [number, number]
type AcDbAcisTriangle = readonly [number, number, number]

const LOOP_TOLERANCE = 1e-6
const BOOLEAN_TAGS = new Set<number>([
  AcDbAcisSabTag.BoolTrue,
  AcDbAcisSabTag.BoolFalse
])

function refOfType(node: AcDbAcisNode, suffix: string): AcDbAcisNode | null {
  return (
    node.refs.find(
      ref => ref !== null && (ref.type === suffix || ref.type.endsWith(suffix))
    ) ?? null
  )
}

function refsOfType(node: AcDbAcisNode, type: string): AcDbAcisNode[] {
  return node.refs.filter(
    (ref): ref is AcDbAcisNode => ref !== null && ref.type === type
  )
}

function distanceSquared(a: AcDbAcisVec3, b: AcDbAcisVec3): number {
  const x = a[0] - b[0]
  const y = a[1] - b[1]
  const z = a[2] - b[2]
  return x * x + y * y + z * z
}

function add(a: AcDbAcisVec3, b: AcDbAcisVec3): AcDbAcisVec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

function subtract(a: AcDbAcisVec3, b: AcDbAcisVec3): AcDbAcisVec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function scale(vector: AcDbAcisVec3, factor: number): AcDbAcisVec3 {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor]
}

function dot(a: AcDbAcisVec3, b: AcDbAcisVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cross(a: AcDbAcisVec3, b: AcDbAcisVec3): AcDbAcisVec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ]
}

function length(vector: AcDbAcisVec3): number {
  return Math.hypot(vector[0], vector[1], vector[2])
}

function normalize(vector: AcDbAcisVec3): AcDbAcisVec3 | null {
  const magnitude = length(vector)
  return magnitude > 1e-12
    ? [vector[0] / magnitude, vector[1] / magnitude, vector[2] / magnitude]
    : null
}

function samePoint(a: AcDbAcisVec3, b: AcDbAcisVec3): boolean {
  return distanceSquared(a, b) <= LOOP_TOLERANCE * LOOP_TOLERANCE
}

function sampleEdge(
  edge: AcDbAcisEdge,
  edgeNode: AcDbAcisNode,
  segments: number
): AcDbAcisVec3[] | null {
  if (
    edge.curve?.kind === 'intcurve' &&
    edge.curve.spline &&
    edge.start &&
    edge.end
  ) {
    const bounds = acdbAcisEdgeParamBounds(edgeNode)
    if (!bounds) return null
    const result = acdbSampleAcisIntcurveSpline(
      edge.curve,
      bounds[0],
      bounds[1],
      segments
    )
    if (!result) return null
    if (
      samePoint(result[0]!, edge.start) &&
      samePoint(result[result.length - 1]!, edge.end)
    )
      return result
    if (
      samePoint(result[0]!, edge.end) &&
      samePoint(result[result.length - 1]!, edge.start)
    )
      return result.reverse()
    return null
  }
  if (edge.curve?.kind === 'ellipse') {
    const bounds = acdbAcisEdgeParamBounds(edgeNode)
    return acdbSampleAcisEllipseArc(
      edge.curve,
      bounds?.[0] ?? 0,
      bounds?.[1] ?? Math.PI * 2,
      segments
    )
  }
  if (edge.curveType === 'straight' && edge.start && edge.end) {
    return [edge.start, edge.end]
  }
  return null
}

function coedgeEdgePoints(
  coedge: AcDbAcisNode,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>,
  segments: number
): {
  edgeIndex: number
  curveType: AcDbAcisEdge['curveType']
  points: AcDbAcisVec3[]
} | null {
  const edgeNode = refsOfType(coedge, 'edge')[0]
  const edge = edgeNode ? edgesByIndex.get(edgeNode.index) : undefined
  const edgePoints =
    edge && edgeNode ? sampleEdge(edge, edgeNode, segments) : null
  if (!edge || !edgeNode || !edgePoints || edgePoints.length < 2) {
    return null
  }

  const sense = coedge.record.tokens.find(
    token =>
      token.tag === AcDbAcisSabTag.BoolTrue ||
      token.tag === AcDbAcisSabTag.BoolFalse
  )
  const points =
    sense?.tag === AcDbAcisSabTag.BoolFalse
      ? [...edgePoints].reverse()
      : edgePoints
  return { edgeIndex: edgeNode.index, curveType: edge.curveType, points }
}

function findNextCoedge(
  coedge: AcDbAcisNode,
  start: AcDbAcisNode,
  edgeIndex: number,
  endPoint: AcDbAcisVec3,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>,
  segments: number
): AcDbAcisNode | null {
  let best: AcDbAcisNode | null = null
  let bestGap = Infinity

  for (const candidate of refsOfType(coedge, 'coedge')) {
    const candidateEdge = refsOfType(candidate, 'edge')[0]
    if (!candidateEdge) continue
    if (candidateEdge.index === edgeIndex && candidate.index !== start.index) {
      continue
    }

    const candidatePoints = coedgeEdgePoints(candidate, edgesByIndex, segments)
    if (!candidatePoints) continue
    const gap = distanceSquared(endPoint, candidatePoints.points[0]!)
    if (gap < bestGap) {
      best = candidate
      bestGap = gap
    }
  }

  return bestGap <= LOOP_TOLERANCE * LOOP_TOLERANCE ? best : null
}

interface AcDbAcisBoundaryLoop {
  readonly points: readonly AcDbAcisVec3[]
  readonly isStraight: boolean
  readonly edges: readonly {
    edgeIndex: number
    curveType: AcDbAcisEdge['curveType']
    points: readonly AcDbAcisVec3[]
  }[]
}

function splineBoundaryInPlane(
  loop: AcDbAcisBoundaryLoop,
  plane: AcDbAcisPlaneParams
): boolean {
  const splineEdges = loop.edges.filter(edge => edge.curveType === 'intcurve')
  if (splineEdges.length === 0) return true
  const normal = normalize(plane.normal)
  return (
    normal !== null &&
    splineEdges.every(edge =>
      edge.points.every(
        point =>
          Math.abs(dot(subtract(point, plane.origin), normal)) <= LOOP_TOLERANCE
      )
    )
  )
}

function sampleBoundaryLoop(
  model: AcDbAcisModel,
  loopIndex: number,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>,
  segments: number,
  ordered = false
): AcDbAcisBoundaryLoop | null {
  const loop = model.nodes[loopIndex]
  if (!loop) return null

  const start = refOfType(loop, 'coedge')
  if (!start) return null

  const points: AcDbAcisVec3[] = []
  const edges: AcDbAcisBoundaryLoop['edges'][number][] = []
  const seen = new Set<number>()
  let coedge: AcDbAcisNode | null = start
  let closed = false
  let isStraight = true

  while (coedge && !seen.has(coedge.index)) {
    seen.add(coedge.index)
    const edgeData = coedgeEdgePoints(coedge, edgesByIndex, segments)
    if (!edgeData) return null
    const edge = edgesByIndex.get(edgeData.edgeIndex)
    if (!edge) return null

    if (edge.curveType !== 'straight') {
      isStraight = false
    }

    if (
      ordered &&
      edgeData.curveType === 'straight' &&
      points.length > 0 &&
      !samePoint(points[points.length - 1]!, edgeData.points[0]!) &&
      samePoint(
        points[points.length - 1]!,
        edgeData.points[edgeData.points.length - 1]!
      )
    ) {
      // Some kernels encode edge orientation separately from coedge sense.
      edgeData.points.reverse()
    }

    if (points.length === 0) {
      points.push(...edgeData.points)
    } else {
      const last = points[points.length - 1]!
      if (!samePoint(last, edgeData.points[0]!)) {
        return null
      }
      points.push(...edgeData.points.slice(1))
    }
    edges.push({
      edgeIndex: edgeData.edgeIndex,
      curveType: edgeData.curveType,
      points: edgeData.points
    })

    const nextCoedge: AcDbAcisNode | null = ordered
      ? (refsOfType(coedge, 'coedge')[0] ?? null)
      : findNextCoedge(
          coedge,
          start,
          edgeData.edgeIndex,
          edgeData.points[edgeData.points.length - 1]!,
          edgesByIndex,
          segments
        )
    if (nextCoedge === null) return null
    if (nextCoedge.index === start.index) {
      closed = true
      break
    }
    if (seen.has(nextCoedge.index)) return null
    coedge = nextCoedge
  }

  if (!closed || !samePoint(points[0]!, points[points.length - 1]!)) {
    return null
  }
  points.pop()

  const uniquePoints: AcDbAcisVec3[] = []
  for (const point of points) {
    const previous = uniquePoints[uniquePoints.length - 1]
    if (!previous || !samePoint(previous, point)) {
      uniquePoints.push(point)
    }
  }
  if (
    uniquePoints.length > 2 &&
    samePoint(uniquePoints[0]!, uniquePoints[uniquePoints.length - 1]!)
  ) {
    uniquePoints.pop()
  }

  return uniquePoints.length >= 3
    ? { points: uniquePoints, isStraight, edges }
    : null
}

function projectToPlane(
  points: readonly AcDbAcisVec3[],
  plane: AcDbAcisPlaneParams
): AcDbAcisVec2[] | null {
  const normal = normalize(plane.normal)
  if (!normal) return null

  const candidateU =
    plane.uDir ?? (Math.abs(normal[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])
  const projectedU = subtract(
    candidateU,
    scale(normal, dot(candidateU, normal))
  )
  const u = normalize(projectedU)
  if (!u) return null
  const v = normalize(cross(normal, u))
  if (!v) return null

  return points.map(point => {
    const relative = subtract(point, plane.origin)
    return [dot(relative, u), dot(relative, v)]
  })
}

function signedArea(points: readonly AcDbAcisVec2[]): number {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const current = points[i]!
    const next = points[(i + 1) % points.length]!
    area += current[0] * next[1] - next[0] * current[1]
  }
  return area / 2
}

function pointInsidePolygon(
  point: AcDbAcisVec2,
  polygon: readonly AcDbAcisVec2[]
): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const current = polygon[i]!
    const previous = polygon[j]!
    if (
      current[1] > point[1] !== previous[1] > point[1] &&
      point[0] <
        ((previous[0] - current[0]) * (point[1] - current[1])) /
          (previous[1] - current[1]) +
          current[0]
    ) {
      inside = !inside
    }
  }
  return inside
}

function cross2(a: AcDbAcisVec2, b: AcDbAcisVec2, c: AcDbAcisVec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

function pointOnSegment(
  point: AcDbAcisVec2,
  start: AcDbAcisVec2,
  end: AcDbAcisVec2,
  epsilon: number
): boolean {
  return (
    Math.abs(cross2(start, end, point)) <= epsilon &&
    point[0] >= Math.min(start[0], end[0]) - epsilon &&
    point[0] <= Math.max(start[0], end[0]) + epsilon &&
    point[1] >= Math.min(start[1], end[1]) - epsilon &&
    point[1] <= Math.max(start[1], end[1]) + epsilon
  )
}

function segmentsIntersect(
  a0: AcDbAcisVec2,
  a1: AcDbAcisVec2,
  b0: AcDbAcisVec2,
  b1: AcDbAcisVec2
): boolean {
  const epsilon = 1e-10
  const o1 = cross2(a0, a1, b0)
  const o2 = cross2(a0, a1, b1)
  const o3 = cross2(b0, b1, a0)
  const o4 = cross2(b0, b1, a1)
  if (
    ((o1 > epsilon && o2 < -epsilon) || (o1 < -epsilon && o2 > epsilon)) &&
    ((o3 > epsilon && o4 < -epsilon) || (o3 < -epsilon && o4 > epsilon))
  ) {
    return true
  }
  return (
    (Math.abs(o1) <= epsilon && pointOnSegment(b0, a0, a1, epsilon)) ||
    (Math.abs(o2) <= epsilon && pointOnSegment(b1, a0, a1, epsilon)) ||
    (Math.abs(o3) <= epsilon && pointOnSegment(a0, b0, b1, epsilon)) ||
    (Math.abs(o4) <= epsilon && pointOnSegment(a1, b0, b1, epsilon))
  )
}

function loopsIntersect(
  first: readonly AcDbAcisVec2[],
  second: readonly AcDbAcisVec2[]
): boolean {
  for (let i = 0; i < first.length; i++) {
    const a0 = first[i]!
    const a1 = first[(i + 1) % first.length]!
    for (let j = 0; j < second.length; j++) {
      const b0 = second[j]!
      const b1 = second[(j + 1) % second.length]!
      if (segmentsIntersect(a0, a1, b0, b1)) return true
    }
  }
  return false
}

function loopSelfIntersects(loop: readonly AcDbAcisVec2[]): boolean {
  for (let i = 0; i < loop.length; i++) {
    const next = (i + 1) % loop.length
    for (let j = i + 1; j < loop.length; j++) {
      const nextJ = (j + 1) % loop.length
      if (next === j || nextJ === i) continue
      if (segmentsIntersect(loop[i]!, loop[next]!, loop[j]!, loop[nextJ]!)) {
        return true
      }
    }
  }
  return false
}

function validRingStrip(
  outer: readonly AcDbAcisVec2[],
  inner: readonly AcDbAcisVec2[]
): boolean {
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i]!
    const b = inner[i]!
    const midpoint: AcDbAcisVec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    if (
      !pointInsidePolygon(midpoint, outer) ||
      pointInsidePolygon(midpoint, inner)
    ) {
      return false
    }
    for (let j = 0; j < outer.length; j++) {
      const next = (j + 1) % outer.length
      if (j !== i && next !== i) {
        if (
          segmentsIntersect(a, b, outer[j]!, outer[next]!) ||
          segmentsIntersect(a, b, inner[j]!, inner[next]!)
        ) {
          return false
        }
      }
      if (j < i && segmentsIntersect(a, b, outer[j]!, inner[j]!)) {
        return false
      }
    }
  }
  return true
}

function isStrictlyInsideTriangle(
  point: AcDbAcisVec2,
  a: AcDbAcisVec2,
  b: AcDbAcisVec2,
  c: AcDbAcisVec2,
  epsilon: number
): boolean {
  return (
    cross2(a, b, point) > epsilon &&
    cross2(b, c, point) > epsilon &&
    cross2(c, a, point) > epsilon
  )
}

function triangulatePolygon(
  points: readonly AcDbAcisVec2[]
): AcDbAcisTriangle[] | null {
  if (points.length < 3 || loopSelfIntersects(points)) return null
  const area = signedArea(points)
  if (Math.abs(area) <= 1e-12) return null

  const remaining = points.map((_, index) => index)
  if (area < 0) remaining.reverse()

  const triangles: AcDbAcisTriangle[] = []
  const epsilon = Math.max(1e-12, Math.abs(area) * 1e-12)
  while (remaining.length > 3) {
    let earFound = false
    for (let i = 0; i < remaining.length; i++) {
      const previousIndex =
        remaining[(i + remaining.length - 1) % remaining.length]!
      const currentIndex = remaining[i]!
      const nextIndex = remaining[(i + 1) % remaining.length]!
      const a = points[previousIndex]!
      const b = points[currentIndex]!
      const c = points[nextIndex]!

      if (cross2(a, b, c) <= epsilon) continue
      const containsVertex = remaining.some(index => {
        if (
          index === previousIndex ||
          index === currentIndex ||
          index === nextIndex
        ) {
          return false
        }
        return isStrictlyInsideTriangle(points[index]!, a, b, c, epsilon)
      })
      if (containsVertex) continue

      triangles.push([previousIndex, currentIndex, nextIndex])
      remaining.splice(i, 1)
      earFound = true
      break
    }
    if (!earFound) return null
  }

  triangles.push([remaining[0]!, remaining[1]!, remaining[2]!])
  return triangles
}

function alignRings(
  reference: readonly AcDbAcisVec3[],
  candidate: readonly AcDbAcisVec3[]
): AcDbAcisVec3[] {
  const count = reference.length
  let best: AcDbAcisVec3[] = [...candidate]
  let bestCost = Infinity

  for (const reverse of [false, true]) {
    for (let offset = 0; offset < count; offset++) {
      let cost = 0
      const aligned: AcDbAcisVec3[] = []
      for (let i = 0; i < count; i++) {
        const index = reverse
          ? (offset - i + count) % count
          : (offset + i) % count
        const point = candidate[index]!
        aligned.push(point)
        cost += distanceSquared(reference[i]!, point)
      }
      if (cost < bestCost) {
        bestCost = cost
        best = aligned
      }
    }
  }
  return best
}

function pushOutwardTriangle(
  triangles: AcDbAcisTriangle[],
  positions: readonly AcDbAcisVec3[],
  indices: AcDbAcisTriangle,
  surface: AcDbAcisConeParams
): void {
  const a = positions[indices[0]]!
  const b = positions[indices[1]]!
  const c = positions[indices[2]]!
  const normal = cross(subtract(b, a), subtract(c, a))
  const axis = normalize(surface.axis)
  if (length(normal) <= 1e-12 || !axis) return

  const center = scale(add(add(a, b), c), 1 / 3)
  const fromOrigin = subtract(center, surface.origin)
  const axial = scale(axis, dot(fromOrigin, axis))
  const radial = subtract(fromOrigin, axial)
  triangles.push(
    dot(normal, radial) < 0 ? [indices[0], indices[2], indices[1]] : indices
  )
}

function pushPlaneTriangle(
  triangles: AcDbAcisTriangle[],
  positions: readonly AcDbAcisVec3[],
  indices: AcDbAcisTriangle,
  normal: AcDbAcisVec3
): void {
  const a = positions[indices[0]]!
  const b = positions[indices[1]]!
  const c = positions[indices[2]]!
  const triangleNormal = cross(subtract(b, a), subtract(c, a))
  if (length(triangleNormal) <= 1e-12) return
  triangles.push(
    dot(triangleNormal, normal) < 0
      ? [indices[0], indices[2], indices[1]]
      : indices
  )
}

function alignOpenArcs(
  reference: readonly AcDbAcisVec3[],
  candidate: readonly AcDbAcisVec3[]
): AcDbAcisVec3[] {
  const directCost =
    distanceSquared(reference[0]!, candidate[0]!) +
    distanceSquared(
      reference[reference.length - 1]!,
      candidate[candidate.length - 1]!
    )
  const reverseCost =
    distanceSquared(reference[0]!, candidate[candidate.length - 1]!) +
    distanceSquared(reference[reference.length - 1]!, candidate[0]!)
  return reverseCost < directCost ? [...candidate].reverse() : [...candidate]
}

function meshPlaneFace(
  face: AcDbAcisFace,
  model: AcDbAcisModel,
  plane: AcDbAcisPlaneParams,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>,
  segments: number,
  diagnostics: string[]
): { mesh: AcDbAcisTriangleMesh; flatFace?: readonly AcDbAcisVec3[] } | null {
  if (face.loops.length === 2) {
    const loops = face.loops.map(loop =>
      sampleBoundaryLoop(model, loop.nodeIndex, edgesByIndex, segments)
    )
    const outer = loops[0]?.points
    const inner = loops[1]?.points
    if (!outer || !inner || outer.length !== inner.length) {
      diagnostics.push(
        `face#${face.nodeIndex}: plane boundary loops are incompatible`
      )
      return null
    }
    if (
      !splineBoundaryInPlane(loops[0]!, plane) ||
      !splineBoundaryInPlane(loops[1]!, plane)
    ) {
      diagnostics.push(`face#${face.nodeIndex}: spline boundary leaves plane`)
      return null
    }

    const firstProjected = projectToPlane(outer, plane)
    const secondProjected = projectToPlane(inner, plane)
    if (!firstProjected || !secondProjected) {
      diagnostics.push(
        `face#${face.nodeIndex}: plane loops cannot be projected`
      )
      return null
    }

    const firstArea = Math.abs(signedArea(firstProjected))
    const secondArea = Math.abs(signedArea(secondProjected))
    const outerPoints = firstArea >= secondArea ? outer : inner
    const innerPoints = firstArea >= secondArea ? inner : outer
    const outerProjected =
      firstArea >= secondArea ? firstProjected : secondProjected
    const innerProjected =
      firstArea >= secondArea ? secondProjected : firstProjected
    if (
      !innerProjected.every(point =>
        pointInsidePolygon(point, outerProjected)
      ) ||
      loopSelfIntersects(outerProjected) ||
      loopSelfIntersects(innerProjected) ||
      loopsIntersect(outerProjected, innerProjected)
    ) {
      diagnostics.push(`face#${face.nodeIndex}: invalid planar hole boundary`)
      return null
    }

    const alignedInner = alignRings(outerPoints, innerPoints)
    const alignedInnerProjected = projectToPlane(alignedInner, plane)
    if (
      !alignedInnerProjected ||
      !validRingStrip(outerProjected, alignedInnerProjected)
    ) {
      diagnostics.push(
        `face#${face.nodeIndex}: invalid planar hole triangulation`
      )
      return null
    }
    const positions = [...outerPoints, ...alignedInner]
    const count = outerPoints.length
    const triangles: AcDbAcisTriangle[] = []
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count
      pushPlaneTriangle(
        triangles,
        positions,
        [i, next, count + i],
        plane.normal
      )
      pushPlaneTriangle(
        triangles,
        positions,
        [next, count + next, count + i],
        plane.normal
      )
    }
    if (triangles.length === 0) {
      diagnostics.push(
        `face#${face.nodeIndex}: plane hole produced no triangles`
      )
      return null
    }
    return {
      mesh: {
        surfaceType: face.surfaceType,
        positions,
        triangles
      }
    }
  }

  if (face.loops.length !== 1) {
    diagnostics.push(
      `face#${face.nodeIndex}: plane tessellation requires one or two boundary loops`
    )
    return null
  }

  const loop = sampleBoundaryLoop(
    model,
    face.loops[0]!.nodeIndex,
    edgesByIndex,
    segments
  )
  if (!loop) {
    diagnostics.push(`face#${face.nodeIndex}: invalid plane boundary loop`)
    return null
  }
  if (!splineBoundaryInPlane(loop, plane)) {
    diagnostics.push(`face#${face.nodeIndex}: spline boundary leaves plane`)
    return null
  }

  const projected = projectToPlane(loop.points, plane)
  const triangles = projected ? triangulatePolygon(projected) : null
  if (!triangles) {
    diagnostics.push(`face#${face.nodeIndex}: plane loop triangulation failed`)
    return null
  }

  return {
    mesh: {
      surfaceType: face.surfaceType,
      positions: loop.points,
      triangles
    },
    ...(loop.isStraight ? { flatFace: loop.points } : {})
  }
}

function meshConeFace(
  face: AcDbAcisFace,
  model: AcDbAcisModel,
  cone: AcDbAcisConeParams,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>,
  segments: number,
  diagnostics: string[]
): AcDbAcisTriangleMesh | null {
  if (face.loops.length === 1) {
    const loop = sampleBoundaryLoop(
      model,
      face.loops[0]!.nodeIndex,
      edgesByIndex,
      segments
    )
    if (!loop) {
      diagnostics.push(`face#${face.nodeIndex}: invalid cone boundary loop`)
      return null
    }

    const arcs = loop.edges.filter(edge => edge.curveType === 'ellipse')
    if (
      loop.edges.length !== 4 ||
      arcs.length !== 2 ||
      loop.edges.some(
        edge => edge.curveType !== 'ellipse' && edge.curveType !== 'straight'
      )
    ) {
      diagnostics.push(
        `face#${face.nodeIndex}: unsupported single-loop cone boundary`
      )
      return null
    }

    const first = arcs[0]!.points
    const second = arcs[1]!.points
    if (first.length !== second.length || first.length < 2) {
      diagnostics.push(
        `face#${face.nodeIndex}: cone boundary arcs are incompatible`
      )
      return null
    }

    const aligned = alignOpenArcs(first, second)
    const positions = [...first, ...aligned]
    const count = first.length
    const triangles: AcDbAcisTriangle[] = []
    for (let i = 0; i + 1 < count; i++) {
      pushOutwardTriangle(triangles, positions, [i, i + 1, count + i], cone)
      pushOutwardTriangle(
        triangles,
        positions,
        [i + 1, count + i + 1, count + i],
        cone
      )
    }
    if (triangles.length === 0) {
      diagnostics.push(
        `face#${face.nodeIndex}: cone patch produced no valid triangles`
      )
      return null
    }
    return { surfaceType: face.surfaceType, positions, triangles }
  }

  if (face.loops.length !== 2) {
    diagnostics.push(
      `face#${face.nodeIndex}: cone tessellation requires one or two boundary loops`
    )
    return null
  }

  const loops = face.loops.map(loop =>
    sampleBoundaryLoop(model, loop.nodeIndex, edgesByIndex, segments)
  )
  const first = loops[0]?.points
  const second = loops[1]?.points
  if (!first || !second || first.length !== second.length) {
    diagnostics.push(
      `face#${face.nodeIndex}: cone boundary loops are incompatible`
    )
    return null
  }

  const aligned = alignRings(first, second)
  const positions = [...first, ...aligned]
  const count = first.length
  const triangles: AcDbAcisTriangle[] = []

  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count
    pushOutwardTriangle(triangles, positions, [i, next, count + i], cone)
    pushOutwardTriangle(
      triangles,
      positions,
      [next, count + next, count + i],
      cone
    )
  }

  if (triangles.length === 0) {
    diagnostics.push(`face#${face.nodeIndex}: cone produced no valid triangles`)
    return null
  }
  return { surfaceType: face.surfaceType, positions, triangles }
}

function skipOptionalBound(
  tokens: readonly { tag: number }[],
  index: number
): number | null {
  const flag = tokens[index]
  if (!flag || !BOOLEAN_TAGS.has(flag.tag)) return null
  if (flag.tag === AcDbAcisSabTag.BoolFalse) return index + 1
  return tokens[index + 1]?.tag === AcDbAcisSabTag.Double ? index + 2 : null
}

function rotationalGenerator(node: AcDbAcisNode): {
  origin: AcDbAcisVec3
  direction: AcDbAcisVec3
  axisOrigin: AcDbAcisVec3
  axis: AcDbAcisVec3
} | null {
  const tokens = node.record.tokens
  const i = tokens.findIndex(
    token =>
      token.tag === AcDbAcisSabTag.EntityType && token.value === 'rot_spl_sur'
  )
  if (
    i < 1 ||
    tokens[i - 1]?.tag !== AcDbAcisSabTag.SubtypeStart ||
    tokens[i + 1]?.tag !== AcDbAcisSabTag.Int ||
    tokens[i + 2]?.tag !== AcDbAcisSabTag.EntityType ||
    tokens[i + 2]?.value !== 'straight' ||
    tokens[i + 3]?.tag !== AcDbAcisSabTag.LocationVec ||
    tokens[i + 4]?.tag !== AcDbAcisSabTag.DirectionVec
  )
    return null
  // Revision-gated straight profiles store two optional parameter endpoints
  // (bool gate, then a double when the bound is present) before the axis.
  let cursor = skipOptionalBound(tokens, i + 5)
  if (cursor === null) return null
  cursor = skipOptionalBound(tokens, cursor)
  if (
    cursor === null ||
    tokens[cursor]?.tag !== AcDbAcisSabTag.LocationVec ||
    tokens[cursor + 1]?.tag !== AcDbAcisSabTag.DirectionVec
  )
    return null
  const values = [
    tokens[i + 3]!.value,
    tokens[i + 4]!.value,
    tokens[cursor]!.value,
    tokens[cursor + 1]!.value
  ]
  if (
    !values.every(
      value =>
        Array.isArray(value) &&
        value.length === 3 &&
        value.every(
          component =>
            typeof component === 'number' && Number.isFinite(component)
        )
    )
  )
    return null
  const [origin, direction, axisOrigin, axis] = values
  if (
    !Array.isArray(origin) ||
    !Array.isArray(direction) ||
    !Array.isArray(axisOrigin) ||
    !Array.isArray(axis)
  )
    return null
  return {
    origin: [origin[0]!, origin[1]!, origin[2]!],
    direction: [direction[0]!, direction[1]!, direction[2]!],
    axisOrigin: [axisOrigin[0]!, axisOrigin[1]!, axisOrigin[2]!],
    axis: [axis[0]!, axis[1]!, axis[2]!]
  }
}

function meshRotationalSplineFace(
  face: AcDbAcisFace,
  model: AcDbAcisModel,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>,
  transform: AcDbAcisAffineTransform | undefined,
  segments: number,
  diagnostics: string[]
): AcDbAcisTriangleMesh | null {
  const fail = (reason: string): null => {
    diagnostics.push(`face#${face.nodeIndex}: ${reason}`)
    return null
  }
  const faceNode = model.nodes[face.nodeIndex]
  const surface = faceNode && refOfType(faceNode, 'spline-surface')
  const generator = surface && rotationalGenerator(surface)
  if (
    !generator ||
    (transform && !acdbAcisTransformIsIdentity(transform)) ||
    face.loops.length !== 1
  )
    return fail('unsupported rotational spline layout or body transform')
  const axis = normalize(generator.axis)
  if (!axis) return fail('invalid rotational spline axis')
  const axialDirection = dot(generator.direction, axis)
  if (Math.abs(axialDirection) < 1e-12)
    return fail('unsupported rotational spline generator')
  const loop = sampleBoundaryLoop(
    model,
    face.loops[0]!.nodeIndex,
    edgesByIndex,
    segments,
    true
  )
  if (
    !loop ||
    loop.edges.length !== 4 ||
    loop.edges.filter(edge => edge.curveType === 'ellipse').length !== 2 ||
    loop.edges.filter(edge => edge.curveType === 'straight').length !== 2 ||
    loop.edges.some(
      (edge, index) => edge.curveType === loop.edges[(index + 1) % 4]!.curveType
    )
  )
    return fail('unsupported rotational spline boundary loop')
  const arcs = loop.edges.filter(edge => edge.curveType === 'ellipse')
  if (
    arcs.some(arc => {
      const node = model.nodes[arc.edgeIndex]
      const bounds = node && acdbAcisEdgeParamBounds(node)
      const span = bounds && Math.abs(bounds[1] - bounds[0])
      return !span || !Number.isFinite(span) || span > Math.PI * 2 + 1e-9
    })
  ) {
    return fail('unsupported rotational spline arc bounds')
  }
  const first = arcs[0]!.points
  const second = [...arcs[1]!.points].reverse()
  if (first.length !== second.length || first.length < 2)
    return fail('incompatible rotational spline boundary arcs')

  const parameter = (point: AcDbAcisVec3) =>
    dot(subtract(point, generator.origin), axis) / axialDirection
  const t0 = parameter(first[0]!)
  const t1 = parameter(second[0]!)
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || Math.abs(t0 - t1) < 1e-12)
    return fail('invalid rotational spline parameter range')
  const generatorAt = (t: number) =>
    add(generator.origin, scale(generator.direction, t))
  const radial = (point: AcDbAcisVec3) => {
    const relative = subtract(point, generator.axisOrigin)
    return subtract(relative, scale(axis, dot(relative, axis)))
  }
  const source0 = radial(generatorAt(t0))
  const source1 = radial(generatorAt(t1))
  const source0Length = length(source0)
  if (source0Length < 1e-9) return fail('rotational spline touches its axis')
  const delta = subtract(source1, source0)
  const deltaSquared = dot(delta, delta)
  const closest =
    deltaSquared > 0
      ? Math.max(0, Math.min(1, -dot(source0, delta) / deltaSquared))
      : 0
  if (length(add(source0, scale(delta, closest))) < 1e-9)
    return fail('rotational spline crosses its axis')
  const tolerance = 1e-6 * Math.max(1, source0Length, length(source1))
  for (let i = 0; i < first.length; i++) {
    const target = radial(first[i]!)
    const targetLength = length(target)
    if (targetLength < 1e-9)
      return fail('rotational spline boundary touches its axis')
    const cosine = dot(source0, target) / (source0Length * targetLength)
    const sine =
      dot(axis, cross(source0, target)) / (source0Length * targetLength)
    const expected = add(
      generator.axisOrigin,
      add(
        scale(axis, dot(subtract(generatorAt(t1), generator.axisOrigin), axis)),
        add(scale(source1, cosine), scale(cross(axis, source1), sine))
      )
    )
    if (
      Math.abs(parameter(first[i]!) - t0) * Math.abs(axialDirection) >
        tolerance ||
      Math.abs(targetLength - source0Length) > tolerance ||
      distanceSquared(expected, second[i]!) > tolerance * tolerance
    )
      return fail('rotational spline boundaries do not match its generator')
  }

  const positions = [...first, ...second]
  const triangles: AcDbAcisTriangle[] = []
  const cone: AcDbAcisConeParams = {
    kind: 'cone',
    origin: generator.axisOrigin,
    axis,
    majorAxis: source0,
    ratio: 1,
    sineAngle: 0,
    cosineAngle: 1
  }
  for (let i = 0; i + 1 < first.length; i++) {
    pushOutwardTriangle(
      triangles,
      positions,
      [i, i + 1, first.length + i],
      cone
    )
    pushOutwardTriangle(
      triangles,
      positions,
      [i + 1, first.length + i + 1, first.length + i],
      cone
    )
  }
  // pushOutwardTriangle drops near-zero-area sectors; accept a non-empty
  // strip the same way meshConeFace does rather than requiring every sector.
  return triangles.length > 0
    ? { surfaceType: face.surfaceType, positions, triangles }
    : fail('rotational spline produced degenerate triangles')
}

/**
 * Samples a face's outer boundary by walking coedges (with sense), matching
 * tessellation's loop order. Prefer this over iterating `geometry.edges` when
 * a closed UV/clipping polygon is required.
 *
 * @param model - Resolved ACIS model graph.
 * @param face - Face whose first loop is treated as the outer boundary.
 * @param edges - Edges from {@link acdbExtractAcisGeometry}.
 * @param segments - Samples per curved edge (≥3). Default 64.
 * @returns Closed-ring points (first ≠ last), or `null` when unresolved.
 */
export function acdbAcisSampleFaceOuterLoop(
  model: AcDbAcisModel,
  face: AcDbAcisFace,
  edges: readonly AcDbAcisEdge[],
  segments = 64
): readonly AcDbAcisVec3[] | null {
  if (face.loops.length === 0) return null
  const sampleCount = Number.isFinite(segments)
    ? Math.max(3, Math.floor(segments))
    : 64
  const edgesByIndex = new Map(edges.map(edge => [edge.nodeIndex, edge]))
  const loop = sampleBoundaryLoop(
    model,
    face.loops[0]!.nodeIndex,
    edgesByIndex,
    sampleCount
  )
  return loop?.points ?? null
}

/**
 * Tessellates supported faces in a decoded SAB/ASM model.
 *
 * Planar faces support a concave outer loop and, where possible, one inner
 * loop. Cone and cylinder faces support matching boundary loops or compatible
 * arc-and-seam patches. Straight-generator rotational splines support validated
 * arc-and-seam patches without a body transform. Unsupported boundaries and
 * surfaces are reported in `diagnostics` so callers retain the wireframe.
 *
 * @param model - Resolved ACIS model graph.
 * @param options - Tessellation quality settings.
 * @returns Per-face triangle meshes, legacy planar rings, and diagnostics.
 */
export function acdbTessellateAcisGeometry(
  model: AcDbAcisModel,
  options: AcDbAcisTessellationOptions = {}
): AcDbAcisMesh {
  const segments = Number.isFinite(options.segments)
    ? Math.max(3, Math.floor(options.segments!))
    : 32
  const geometry: AcDbAcisGeometry = acdbExtractAcisGeometry(model)
  const transforms = acdbAcisBuildNodeTransforms(model)
  const edgesByIndex = new Map(
    geometry.edges.map(edge => [edge.nodeIndex, edge])
  )
  const faces: AcDbAcisVec3[][] = []
  const triangles: AcDbAcisTriangleMesh[] = []
  const diagnostics: string[] = []

  for (const face of geometry.faces) {
    if (face.surface?.kind === 'plane') {
      const result = meshPlaneFace(
        face,
        model,
        face.surface,
        edgesByIndex,
        segments,
        diagnostics
      )
      if (result) {
        triangles.push(result.mesh)
        if (result.flatFace) faces.push([...result.flatFace])
      }
      continue
    }
    if (face.surface?.kind === 'cone') {
      const mesh = meshConeFace(
        face,
        model,
        face.surface,
        edgesByIndex,
        segments,
        diagnostics
      )
      if (mesh) triangles.push(mesh)
      continue
    }
    if (face.surfaceType === 'spline') {
      const mesh = meshRotationalSplineFace(
        face,
        model,
        edgesByIndex,
        transforms.get(face.nodeIndex),
        segments,
        diagnostics
      )
      if (mesh) {
        triangles.push(mesh)
      }
      continue
    }
    diagnostics.push(
      `face#${face.nodeIndex}: unsupported ${face.surfaceType} surface`
    )
  }

  return { faces, triangles, diagnostics }
}
