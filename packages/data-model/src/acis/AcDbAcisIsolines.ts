import { acdbDecodeAcisModel } from './AcDbAcisDecode.js'
import type { AcDbAcisModel } from './AcDbAcisEntities.js'
import {
  type AcDbAcisEdge,
  type AcDbAcisFace,
  type AcDbAcisPlaneParams,
  type AcDbAcisVec3,
  acdbExtractAcisGeometry
} from './AcDbAcisGeometry.js'
import { acdbAcisSampleFaceOuterLoop } from './AcDbAcisTessellation.js'

type AcDbAcisVec2 = readonly [number, number]

const DEFAULT_ELLIPSE_SAMPLES = 64

function subtract(a: AcDbAcisVec3, b: AcDbAcisVec3): AcDbAcisVec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function scale(vector: AcDbAcisVec3, factor: number): AcDbAcisVec3 {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor]
}

function add(a: AcDbAcisVec3, b: AcDbAcisVec3): AcDbAcisVec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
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
 * Builds AutoCAD-style U/V isoline segments for planar ACIS faces.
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

  const geometry = acdbExtractAcisGeometry(model)
  const segments: number[] = []
  for (const face of geometry.faces) {
    if (face.surface?.kind !== 'plane') continue
    appendPlanarFaceIsolines(
      segments,
      model,
      face,
      face.surface,
      geometry.edges,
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
 * Decodes SAB bytes and returns planar U/V isoline segments.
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
