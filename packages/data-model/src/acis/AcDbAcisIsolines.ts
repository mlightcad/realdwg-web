import { acdbDecodeAcisModel } from './AcDbAcisDecode.js'
import type { AcDbAcisModel, AcDbAcisNode } from './AcDbAcisEntities.js'
import {
  type AcDbAcisEdge,
  acdbAcisEdgeParamBounds,
  type AcDbAcisFace,
  type AcDbAcisPlaneParams,
  type AcDbAcisVec3,
  acdbExtractAcisGeometry,
  acdbSampleAcisEllipseArc,
  acdbSampleAcisIntcurveSpline
} from './AcDbAcisGeometry.js'
import { acdbAcisSampleFaceOuterLoop } from './AcDbAcisTessellation.js'

type AcDbAcisVec2 = readonly [number, number]

const DEFAULT_ELLIPSE_SAMPLES = 64
const DEFAULT_EDGE_SAMPLES = 48
const DEFAULT_ISOLINE_SAMPLES = 32
/** Endpoint chaining tolerance relative to the longer edge span. */
const EDGE_CHAIN_TOLERANCE = 1e-4

function subtract(a: AcDbAcisVec3, b: AcDbAcisVec3): AcDbAcisVec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function scale(vector: AcDbAcisVec3, factor: number): AcDbAcisVec3 {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor]
}

function add(a: AcDbAcisVec3, b: AcDbAcisVec3): AcDbAcisVec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

function lerp(a: AcDbAcisVec3, b: AcDbAcisVec3, t: number): AcDbAcisVec3 {
  return add(a, scale(subtract(b, a), t))
}

function distance(a: AcDbAcisVec3, b: AcDbAcisVec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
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

function normalize(vector: AcDbAcisVec3): AcDbAcisVec3 | null {
  const length = Math.hypot(vector[0], vector[1], vector[2])
  if (length < 1e-12) return null
  return [vector[0] / length, vector[1] / length, vector[2] / length]
}

function planeAxes(
  plane: AcDbAcisPlaneParams
): { origin: AcDbAcisVec3; u: AcDbAcisVec3; v: AcDbAcisVec3 } | null {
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
  return { origin: plane.origin, u, v }
}

function toUv(
  point: AcDbAcisVec3,
  axes: { origin: AcDbAcisVec3; u: AcDbAcisVec3; v: AcDbAcisVec3 }
): AcDbAcisVec2 {
  const relative = subtract(point, axes.origin)
  return [dot(relative, axes.u), dot(relative, axes.v)]
}

function fromUv(
  uv: AcDbAcisVec2,
  axes: { origin: AcDbAcisVec3; u: AcDbAcisVec3; v: AcDbAcisVec3 }
): AcDbAcisVec3 {
  return add(add(axes.origin, scale(axes.u, uv[0])), scale(axes.v, uv[1]))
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
          (previous[1] - current[1] || Number.EPSILON) +
          current[0]
    ) {
      inside = !inside
    }
  }
  return inside
}

function pushSegment(
  segments: number[],
  a: AcDbAcisVec3,
  b: AcDbAcisVec3
): void {
  segments.push(a[0], a[1], a[2], b[0], b[1], b[2])
}

function pushPolyline(
  segments: number[],
  points: readonly AcDbAcisVec3[]
): void {
  for (let i = 0; i + 1 < points.length; i++) {
    pushSegment(segments, points[i]!, points[i + 1]!)
  }
}

/** Exact type match — do not use endsWith('edge'), which also matches `coedge`. */
function refOfExactType(
  node: AcDbAcisNode,
  type: string
): AcDbAcisNode | null {
  return node.refs.find(ref => ref !== null && ref.type === type) ?? null
}

function refsOfExactType(node: AcDbAcisNode, type: string): AcDbAcisNode[] {
  return node.refs.filter(
    (ref): ref is AcDbAcisNode => ref !== null && ref.type === type
  )
}

/**
 * Clips an axis-aligned UV line against a polygon by sampling and keeping
 * contiguous interior spans (sufficient for AutoCAD-style surface isolines).
 */
function clipAxisLineToPolygon(
  segments: number[],
  polygon: readonly AcDbAcisVec2[],
  axes: { origin: AcDbAcisVec3; u: AcDbAcisVec3; v: AcDbAcisVec3 },
  fixed: { u?: number; v?: number },
  minU: number,
  maxU: number,
  minV: number,
  maxV: number
): void {
  const samples = 128
  const points: { inside: boolean; p: AcDbAcisVec3 }[] = []
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const uv: AcDbAcisVec2 =
      fixed.u != null
        ? [fixed.u, minV + t * (maxV - minV)]
        : [minU + t * (maxU - minU), fixed.v!]
    points.push({
      inside: pointInsidePolygon(uv, polygon),
      p: fromUv(uv, axes)
    })
  }
  let runStart: number | null = null
  for (let i = 0; i < points.length; i++) {
    const inside = points[i]!.inside
    if (inside && runStart == null) {
      runStart = i
    }
    if ((!inside || i === points.length - 1) && runStart != null) {
      const end = inside && i === points.length - 1 ? i : i - 1
      if (end > runStart) {
        pushSegment(segments, points[runStart]!.p, points[end]!.p)
      }
      runStart = null
    }
  }
}

/**
 * Builds AutoCAD-style U/V isoline segments for ACIS faces.
 *
 * Planar faces use clipped UV lines. Non-planar four-sided faces (torus
 * patches, sweeps, etc.) use a Coons blend of the boundary curves — enough
 * for wireframe display without a full NURBS evaluator.
 *
 * @param model - Decoded ACIS model.
 * @param uIsolines - Number of U isolines (DXF 71).
 * @param vIsolines - Number of V isolines (DXF 72).
 * @returns Flat line-segment endpoint pairs, or an empty buffer when none apply.
 */
export function acdbAcisIsolineSegmentsFromModel(
  model: AcDbAcisModel,
  uIsolines: number,
  vIsolines: number
): Float32Array {
  const uCount = Math.max(0, Math.min(64, Math.round(uIsolines)))
  const vCount = Math.max(0, Math.min(64, Math.round(vIsolines)))
  if (
    !Number.isFinite(uCount) ||
    !Number.isFinite(vCount) ||
    (uCount === 0 && vCount === 0)
  ) {
    return new Float32Array(0)
  }

  let geometry
  try {
    geometry = acdbExtractAcisGeometry(model)
  } catch {
    // Incomplete/mocked models must not break SURFACE wireframe rebuild.
    return new Float32Array(0)
  }
  const edgesByIndex = new Map(
    geometry.edges.map(edge => [edge.nodeIndex, edge])
  )
  const segments: number[] = []
  for (const face of geometry.faces) {
    if (face.surface?.kind === 'plane') {
      appendPlanarFaceIsolines(
        segments,
        model,
        face,
        face.surface,
        geometry.edges,
        uCount,
        vCount
      )
      continue
    }
    appendQuadFaceIsolines(
      segments,
      model,
      face,
      edgesByIndex,
      uCount,
      vCount
    )
  }
  return new Float32Array(segments)
}

/**
 * Appends U/V isolines for one planar face, clipped to its outer loop.
 */
function appendPlanarFaceIsolines(
  segments: number[],
  model: AcDbAcisModel,
  face: AcDbAcisFace,
  plane: AcDbAcisPlaneParams,
  edges: readonly AcDbAcisEdge[],
  uCount: number,
  vCount: number
): void {
  const axes = planeAxes(plane)
  if (!axes) return

  const boundary = acdbAcisSampleFaceOuterLoop(
    model,
    face,
    edges,
    DEFAULT_ELLIPSE_SAMPLES
  )
  if (!boundary || boundary.length < 3) return

  const polygon = boundary.map(point => toUv(point, axes))
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (const [u, v] of polygon) {
    minU = Math.min(minU, u)
    maxU = Math.max(maxU, u)
    minV = Math.min(minV, v)
    maxV = Math.max(maxV, v)
  }
  if (!(maxU > minU) || !(maxV > minV)) return

  // Interior isolines: n lines divide the range into n+1 spans.
  for (let i = 1; i <= uCount; i++) {
    const u = minU + (i / (uCount + 1)) * (maxU - minU)
    clipAxisLineToPolygon(
      segments,
      polygon,
      axes,
      { u },
      minU,
      maxU,
      minV,
      maxV
    )
  }
  for (let i = 1; i <= vCount; i++) {
    const v = minV + (i / (vCount + 1)) * (maxV - minV)
    clipAxisLineToPolygon(
      segments,
      polygon,
      axes,
      { v },
      minU,
      maxU,
      minV,
      maxV
    )
  }
}

/**
 * Samples one B-rep edge into a polyline for Coons isoline construction.
 */
function sampleEdgePolyline(
  model: AcDbAcisModel,
  edge: AcDbAcisEdge,
  samples: number
): AcDbAcisVec3[] | null {
  const edgeNode = model.nodes[edge.nodeIndex]
  const bounds = edgeNode ? acdbAcisEdgeParamBounds(edgeNode) : null

  if (edge.curve?.kind === 'ellipse') {
    return acdbSampleAcisEllipseArc(
      edge.curve,
      bounds?.[0] ?? 0,
      bounds?.[1] ?? Math.PI * 2,
      samples
    )
  }

  if (edge.curve?.kind === 'intcurve') {
    const sampled = acdbSampleAcisIntcurveSpline(
      edge.curve,
      bounds?.[0] ?? 0,
      bounds?.[1] ?? 1,
      samples
    )
    if (sampled && sampled.length > 1) return sampled
    if (edge.curve.controlPoints.length > 1) {
      return [...edge.curve.controlPoints]
    }
  }

  if (edge.start && edge.end) {
    const points: AcDbAcisVec3[] = []
    for (let i = 0; i <= samples; i++) {
      points.push(lerp(edge.start, edge.end, i / samples))
    }
    return points
  }
  return null
}

/**
 * Collects the face's outer-loop edges in coedge order (when the ring is
 * four-sided). Falls back to all model edges for single-face payloads.
 */
function faceQuadEdges(
  model: AcDbAcisModel,
  face: AcDbAcisFace,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>
): AcDbAcisEdge[] | null {
  if (face.loops.length === 0) return null
  const loop = model.nodes[face.loops[0]!.nodeIndex]
  if (!loop) return null
  const start = refOfExactType(loop, 'coedge')
  if (!start) return null

  const edges: AcDbAcisEdge[] = []
  const seen = new Set<number>()
  let coedge: AcDbAcisNode | null = start
  while (coedge && !seen.has(coedge.index)) {
    seen.add(coedge.index)
    const edgeNode = refOfExactType(coedge, 'edge')
    const edge = edgeNode ? edgesByIndex.get(edgeNode.index) : undefined
    if (!edge) return null
    edges.push(edge)

    // next_coedge is the first coedge-typed ref (same as loopCoedgeCount /
    // ordered tessellation walks). Preferring "first unseen" can jump to a
    // partner coedge on an adjacent face.
    const next: AcDbAcisNode | null =
      refsOfExactType(coedge, 'coedge')[0] ?? null
    if (!next || next.index === start.index) break
    coedge = next
  }

  if (edges.length === 4) return edges

  // Single-face SAB payloads sometimes have a broken coedge ring but still
  // expose exactly four edges on the extracted geometry.
  if (edgesByIndex.size === 4) {
    return [...edgesByIndex.values()]
  }
  return null
}

/**
 * Chains sampled edge polylines into a closed oriented loop by endpoint match.
 */
function orientQuadLoop(
  sampled: readonly (readonly AcDbAcisVec3[])[]
): AcDbAcisVec3[][] | null {
  if (sampled.length !== 4) return null
  let span = 0
  for (const curve of sampled) {
    span = Math.max(span, distance(curve[0]!, curve[curve.length - 1]!))
  }
  const tolerance = Math.max(1e-6, span * EDGE_CHAIN_TOLERANCE)

  const used = new Set<number>([0])
  const oriented: AcDbAcisVec3[][] = [[...sampled[0]!]]
  let currentEnd = oriented[0]![oriented[0]!.length - 1]!

  while (oriented.length < 4) {
    let bestIndex = -1
    let bestReverse = false
    let bestDistance = Infinity
    for (let i = 0; i < 4; i++) {
      if (used.has(i)) continue
      const curve = sampled[i]!
      const d0 = distance(currentEnd, curve[0]!)
      const d1 = distance(currentEnd, curve[curve.length - 1]!)
      if (d0 < bestDistance) {
        bestDistance = d0
        bestIndex = i
        bestReverse = false
      }
      if (d1 < bestDistance) {
        bestDistance = d1
        bestIndex = i
        bestReverse = true
      }
    }
    if (bestIndex < 0 || bestDistance > tolerance) return null
    used.add(bestIndex)
    const next = bestReverse
      ? [...sampled[bestIndex]!].reverse()
      : [...sampled[bestIndex]!]
    oriented.push(next)
    currentEnd = next[next.length - 1]!
  }

  if (distance(oriented[0]![0]!, currentEnd) > tolerance) return null
  return oriented
}

function sampleCurveAt(
  curve: readonly AcDbAcisVec3[],
  t: number
): AcDbAcisVec3 {
  const clamped = Math.max(0, Math.min(1, t))
  const index = clamped * (curve.length - 1)
  const i0 = Math.floor(index)
  const i1 = Math.min(curve.length - 1, i0 + 1)
  return lerp(curve[i0]!, curve[i1]!, index - i0)
}

/**
 * Appends Coons-patch U/V isolines for a four-sided non-planar face.
 */
function appendQuadFaceIsolines(
  segments: number[],
  model: AcDbAcisModel,
  face: AcDbAcisFace,
  edgesByIndex: ReadonlyMap<number, AcDbAcisEdge>,
  uCount: number,
  vCount: number
): void {
  const edges = faceQuadEdges(model, face, edgesByIndex)
  if (!edges || edges.length !== 4) return

  const sampled: AcDbAcisVec3[][] = []
  for (const edge of edges) {
    const polyline = sampleEdgePolyline(model, edge, DEFAULT_EDGE_SAMPLES)
    if (!polyline || polyline.length < 2) return
    sampled.push(polyline)
  }

  const oriented = orientQuadLoop(sampled)
  if (!oriented) return

  // Loop e0,e1,e2,e3 → Coons sides C0 (bottom), C1 (right), C2 (top), C3 (left).
  const c0 = oriented[0]!
  const c1 = oriented[1]!
  const c2 = [...oriented[2]!].reverse()
  const c3 = [...oriented[3]!].reverse()
  const p00 = c0[0]!
  const p10 = c0[c0.length - 1]!
  const p01 = c2[0]!
  const p11 = c2[c2.length - 1]!

  const evaluate = (u: number, v: number): AcDbAcisVec3 => {
    const term = add(
      add(scale(sampleCurveAt(c0, u), 1 - v), scale(sampleCurveAt(c2, u), v)),
      add(scale(sampleCurveAt(c3, v), 1 - u), scale(sampleCurveAt(c1, v), u))
    )
    const corner = add(
      add(scale(p00, (1 - u) * (1 - v)), scale(p10, u * (1 - v))),
      add(scale(p01, (1 - u) * v), scale(p11, u * v))
    )
    return subtract(term, corner)
  }

  for (let i = 1; i <= uCount; i++) {
    const u = i / (uCount + 1)
    const points: AcDbAcisVec3[] = []
    for (let k = 0; k <= DEFAULT_ISOLINE_SAMPLES; k++) {
      points.push(evaluate(u, k / DEFAULT_ISOLINE_SAMPLES))
    }
    pushPolyline(segments, points)
  }
  for (let j = 1; j <= vCount; j++) {
    const v = j / (vCount + 1)
    const points: AcDbAcisVec3[] = []
    for (let k = 0; k <= DEFAULT_ISOLINE_SAMPLES; k++) {
      points.push(evaluate(k / DEFAULT_ISOLINE_SAMPLES, v))
    }
    pushPolyline(segments, points)
  }
}

/**
 * Decodes SAB bytes and returns U/V isoline segments.
 *
 * @param sabBytes - Raw SAB/ASM payload.
 * @param uIsolines - Number of U isolines (DXF 71).
 * @param vIsolines - Number of V isolines (DXF 72).
 */
export function acdbAcisIsolineSegmentsFromSab(
  sabBytes: Uint8Array,
  uIsolines: number,
  vIsolines: number
): Float32Array {
  const model = acdbDecodeAcisModel(sabBytes)
  if (!model) return new Float32Array(0)
  return acdbAcisIsolineSegmentsFromModel(model, uIsolines, vIsolines)
}
