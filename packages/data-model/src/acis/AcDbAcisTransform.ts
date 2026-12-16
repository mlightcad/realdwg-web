/**
 * ACIS body `transform` entity parsing and application.
 *
 * Each `body` may reference a `transform` that maps body-space geometry into
 * model space: `p' = scale * (x*px + y*py + z*pz) + translation`. Wireframe
 * extraction must apply this or solids appear far from sibling 2D entities
 * (common when ACIS points stay in a pre-block coordinate frame).
 */

import type { AcDbAcisModel, AcDbAcisNode } from './AcDbAcisEntities.js'
import type { AcDbAcisSabVector } from './AcDbAcisSab.js'
import { AcDbAcisSabTag } from './AcDbAcisSab.js'

/** Affine transform carried by an ACIS `transform` entity. */
export interface AcDbAcisAffineTransform {
  /** Image of the unit X axis. */
  readonly xAxis: AcDbAcisSabVector
  /** Image of the unit Y axis. */
  readonly yAxis: AcDbAcisSabVector
  /** Image of the unit Z axis. */
  readonly zAxis: AcDbAcisSabVector
  /** Translation applied after rotation/scale. */
  readonly translation: AcDbAcisSabVector
  /** Uniform scale factor. */
  readonly scale: number
}

const IDENTITY: AcDbAcisAffineTransform = {
  xAxis: [1, 0, 0],
  yAxis: [0, 1, 0],
  zAxis: [0, 0, 1],
  translation: [0, 0, 0],
  scale: 1
}

const NEAR_EPS = 1e-12

const VEC_TAGS = new Set<number>([
  AcDbAcisSabTag.LocationVec,
  AcDbAcisSabTag.DirectionVec
])

const near = (a: number, b: number): boolean => Math.abs(a - b) <= NEAR_EPS

const nearVec = (v: AcDbAcisSabVector, e: AcDbAcisSabVector): boolean =>
  near(v[0], e[0]) && near(v[1], e[1]) && near(v[2], e[2])

/**
 * Returns the identity body transform.
 */
export function acdbAcisIdentityTransform(): AcDbAcisAffineTransform {
  return IDENTITY
}

/**
 * Returns true when two affine transforms are numerically equal.
 *
 * @param a - First transform.
 * @param b - Second transform.
 */
export function acdbAcisTransformsEqual(
  a: AcDbAcisAffineTransform,
  b: AcDbAcisAffineTransform
): boolean {
  return (
    near(a.scale, b.scale) &&
    nearVec(a.xAxis, b.xAxis) &&
    nearVec(a.yAxis, b.yAxis) &&
    nearVec(a.zAxis, b.zAxis) &&
    nearVec(a.translation, b.translation)
  )
}

/**
 * Parses an ACIS `transform` node into an affine transform.
 *
 * SAB stores transforms as either typed vectors plus a scale double or a
 * literal matrix string. Literal matrix axes already include scaling, so its
 * trailing kernel scale hint is not applied a second time.
 *
 * @param node - Resolved `transform` entity node.
 */
export function acdbAcisParseTransform(
  node: AcDbAcisNode
): AcDbAcisAffineTransform | null {
  const vectors: AcDbAcisSabVector[] = []
  let scale: number | undefined
  for (const token of node.record.tokens) {
    if (VEC_TAGS.has(token.tag)) {
      vectors.push(token.value as AcDbAcisSabVector)
      continue
    }
    if (
      token.tag === AcDbAcisSabTag.Double &&
      vectors.length >= 4 &&
      scale === undefined
    ) {
      scale = token.value as number
    }
  }

  if (vectors.length >= 4) {
    return {
      xAxis: vectors[0]!,
      yAxis: vectors[1]!,
      zAxis: vectors[2]!,
      translation: vectors[3]!,
      scale: scale ?? 1
    }
  }

  const literal = node.record.tokens.find(
    token => token.tag === AcDbAcisSabTag.LiteralStr
  )
  if (typeof literal?.value !== 'string') return null
  const values = literal.value.trim().split(/\s+/).slice(0, 13).map(Number)
  if (values.length < 13 || values.some(value => !Number.isFinite(value))) {
    return null
  }
  // Literal transform matrices already include scale in their axis vectors.
  return {
    xAxis: [values[0]!, values[1]!, values[2]!],
    yAxis: [values[3]!, values[4]!, values[5]!],
    zAxis: [values[6]!, values[7]!, values[8]!],
    translation: [values[9]!, values[10]!, values[11]!],
    scale: 1
  }
}

/**
 * Returns the affine transform referenced by a `body` node, or identity when
 * the body has no resolvable `transform`.
 *
 * @param body - Resolved `body` entity node.
 */
export function acdbAcisTransformFromBody(
  body: AcDbAcisNode
): AcDbAcisAffineTransform {
  const transformNode = body.refs.find(ref => ref?.type === 'transform')
  if (transformNode == null) return IDENTITY
  return acdbAcisParseTransform(transformNode) ?? IDENTITY
}

/**
 * Returns true when `transform` is (numerically) the identity.
 *
 * @param transform - Affine transform to test.
 */
export function acdbAcisTransformIsIdentity(
  transform: AcDbAcisAffineTransform
): boolean {
  return acdbAcisTransformsEqual(transform, IDENTITY)
}

/**
 * Transforms a point: `scale * (x*px + y*py + z*pz) + translation`.
 *
 * @param point - Body-space point.
 * @param transform - Body transform.
 */
export function acdbAcisTransformPoint(
  point: AcDbAcisSabVector,
  transform: AcDbAcisAffineTransform
): AcDbAcisSabVector {
  const s = transform.scale
  const [px, py, pz] = point
  const { xAxis: x, yAxis: y, zAxis: z, translation: t } = transform
  return [
    s * (x[0] * px + y[0] * py + z[0] * pz) + t[0],
    s * (x[1] * px + y[1] * py + z[1] * pz) + t[1],
    s * (x[2] * px + y[2] * py + z[2] * pz) + t[2]
  ]
}

/**
 * Transforms a direction / free vector (rotation + scale, no translation).
 *
 * @param direction - Body-space direction.
 * @param transform - Body transform.
 */
export function acdbAcisTransformDirection(
  direction: AcDbAcisSabVector,
  transform: AcDbAcisAffineTransform
): AcDbAcisSabVector {
  const s = transform.scale
  const [dx, dy, dz] = direction
  const { xAxis: x, yAxis: y, zAxis: z } = transform
  return [
    s * (x[0] * dx + y[0] * dy + z[0] * dz),
    s * (x[1] * dx + y[1] * dy + z[1] * dz),
    s * (x[2] * dx + y[2] * dy + z[2] * dz)
  ]
}

/**
 * Walks each body DAG and records the owning body's transform per node index.
 *
 * Attribute entities are skipped so owner back-pointers cannot cross bodies.
 * Shared nodes keep the first body's transform.
 *
 * @param model - Resolved ACIS model graph.
 */
export function acdbAcisBuildNodeTransforms(
  model: AcDbAcisModel
): ReadonlyMap<number, AcDbAcisAffineTransform> {
  const map = new Map<number, AcDbAcisAffineTransform>()

  const visit = (
    node: AcDbAcisNode | null | undefined,
    transform: AcDbAcisAffineTransform,
    seen: Set<number>
  ): void => {
    if (node == null || seen.has(node.index)) return
    if (node.type.includes('attrib')) return
    seen.add(node.index)
    if (!map.has(node.index)) {
      map.set(node.index, transform)
    }
    for (const ref of node.refs ?? []) {
      visit(ref, transform, seen)
    }
  }

  for (const body of model.bodies ?? []) {
    visit(body, acdbAcisTransformFromBody(body), new Set())
  }
  return map
}

/**
 * Picks a single body transform shared by every body in the model.
 *
 * Returns identity when there is no body, or when bodies disagree on
 * transform (callers that need per-body mapping should use
 * {@link acdbAcisBuildNodeTransforms}).
 *
 * @param model - Resolved ACIS model graph.
 */
export function acdbAcisModelSpaceTransform(
  model: AcDbAcisModel
): AcDbAcisAffineTransform {
  const bodies = model.bodies ?? []
  if (bodies.length === 0) return IDENTITY
  const transforms = bodies.map(acdbAcisTransformFromBody)
  const first = transforms[0]!
  for (let i = 1; i < transforms.length; i++) {
    if (!acdbAcisTransformsEqual(transforms[i]!, first)) {
      return IDENTITY
    }
  }
  return first
}

/**
 * Applies an affine transform to a flat wireframe segment buffer in place
 * style (returns a new buffer).
 *
 * @param segments - `[x,y,z,x,y,z,...]` endpoint pairs.
 * @param transform - Transform to apply to every endpoint.
 */
export function acdbAcisTransformSegments(
  segments: Float32Array,
  transform: AcDbAcisAffineTransform
): Float32Array {
  if (acdbAcisTransformIsIdentity(transform) || segments.length < 3) {
    return segments
  }
  const out = new Float32Array(segments.length)
  for (let i = 0; i + 2 < segments.length; i += 3) {
    const [x, y, z] = acdbAcisTransformPoint(
      [segments[i]!, segments[i + 1]!, segments[i + 2]!],
      transform
    )
    out[i] = x
    out[i + 1] = y
    out[i + 2] = z
  }
  return out
}
