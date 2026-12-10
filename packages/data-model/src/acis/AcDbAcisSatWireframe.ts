/**
 * Best-effort wireframe extraction from SAT/ASM text (non-SAB) payloads.
 * Used when ACSH history provides inline text rather than ACDSDATA binary.
 */

import {
  type AcDbAcisEllipseCurveParams,
  type AcDbAcisVec3,
  acdbSampleAcisEllipseArc,
} from './AcDbAcisGeometry.js'
import {
  type AcDbAcisAffineTransform,
  acdbAcisIdentityTransform,
  acdbAcisTransformIsIdentity,
  acdbAcisTransformPoint,
  acdbAcisTransformsEqual,
} from './AcDbAcisTransform.js'

const DEFAULT_ELLIPSE_SAMPLES = 16

/** SAT major version from the leading header integer, or `0` when absent. */
function satVersionFromText(satText: string): number {
  const match = /^\s*(\d+)\b/.exec(satText)
  return match ? Number(match[1]) : 0
}

/**
 * Reads numeric tokens from one SAT record, skipping pointers and sentinel tokens.
 *
 * When {@link skipLeadingIndex} is true, only a leading ACIS sequence number
 * (`-N` as the first token, e.g. `-3 straight-curve …`) is dropped. Older
 * logic skipped the first integer anywhere in the record, which ate the `0`
 * Z component of unindexed ASM records such as
 * `straight-curve $-1 43623.9 156566.9 0 -1 0 0` and left the wireframe empty
 * — extents then fell back to untransformed `point` coordinates and REGION
 * inserts appeared millions of units away.
 *
 * ACIS 7.0+ (SAT version ≥ 700) inserts an integer entity id after the first
 * attribute pointer. That id must be skipped for both multi-pointer records
 * (`straight-curve $-1 -1 $-1 …`) and single-pointer records such as
 * `transform $-1 -1 1 0 0 …`, where the token after the id is numeric.
 *
 * @param record - One SAT entity record line.
 * @param skipLeadingIndex - When true, skip a leading `-N` sequence number.
 * @param skipEntityId - When true (SAT ≥ 700), skip the entity-id integer
 *   after the first `$` pointer. Also skips when the `$ id $` pattern is
 *   present so multi-pointer v700 records stay correct even without a header.
 */
function readSatNumericTokens(
  record: string,
  skipLeadingIndex = true,
  skipEntityId = false
): number[] {
  const parts = record.split(/\s+/).filter(part => part.length > 0)
  const recordTypeIndex = parts.findIndex(part =>
    /^(?:transform|straight-curve|ellipse-curve)$/.test(part)
  )
  let start = 0
  if (skipLeadingIndex && recordTypeIndex === 1 && /^-\d+$/.test(parts[0]!)) {
    start = 1
  }
  const pointerIndex = recordTypeIndex >= 0 ? recordTypeIndex + 1 : -1
  const idTokenIndex = pointerIndex >= 0 ? pointerIndex + 1 : -1
  const hasAttributePointer =
    pointerIndex >= 0 && parts[pointerIndex]?.startsWith('$') === true
  const idLooksIntegral = /^-?\d+$/.test(parts[idTokenIndex] ?? '')
  const nextAfterId = parts[idTokenIndex + 1]
  // `$ id $` is unambiguous even without a version header; version ≥ 700 also
  // covers `transform $-1 -1 <matrix…>` where the next token is numeric.
  const entityIdIndex =
    hasAttributePointer &&
    idLooksIntegral &&
    (skipEntityId || nextAfterId?.startsWith('$') === true)
      ? idTokenIndex
      : -1
  const values: number[] = []
  for (let i = start; i < parts.length; i++) {
    const part = parts[i]!
    if (i === entityIdIndex) {
      continue
    }
    if (part.startsWith('$') || part === 'I' || part === 'F' || part === '#') {
      continue
    }
    // Accept ACIS floats that may start with `.` or `+` (e.g. `.5`, `+1e-3`).
    // Entity-type / flag words become NaN via parseFloat and are skipped.
    const value = Number.parseFloat(part)
    if (Number.isFinite(value)) {
      values.push(value)
    }
  }
  return values
}

/** Appends one line segment (`a` → `b`) to a flat coordinate buffer. */
function pushSegment(
  segments: number[],
  a: AcDbAcisVec3,
  b: AcDbAcisVec3,
): void {
  segments.push(a[0], a[1], a[2], b[0], b[1], b[2])
}

/** Splits SAT text into individual `#`-delimited entity records. */
function splitSatRecords(satText: string): string[] {
  return satText
    .split('#')
    .map(record => record.trim())
    .filter(record => record.length > 0)
}

/**
 * Indexes SAT entity records by pointer index.
 *
 * Uses an explicit `-N` sequence number when present; otherwise falls back to
 * appearance order (ACIS files without sequence numbers).
 *
 * @param records - `#`-split SAT entity records.
 */
function indexSatRecords(records: readonly string[]): (string | undefined)[] {
  const byIndex: (string | undefined)[] = []
  records.forEach((record, appearanceIndex) => {
    const match = /^-(\d+)\b/.exec(record)
    const index = match ? Number(match[1]) : appearanceIndex
    byIndex[index] = record
  })
  return byIndex
}

/**
 * Parses a SAT `transform` record into an affine transform.
 *
 * Layout after pointers: three axis vectors (9 doubles), translation (3),
 * then uniform scale.
 *
 * @param record - One SAT entity record.
 * @param skipEntityId - When true, skip the ACIS 7.0+ entity-id field.
 */
function parseSatTransform(
  record: string,
  skipEntityId = false
): AcDbAcisAffineTransform | null {
  if (!/(?:^|\s)transform\b/.test(record)) return null
  const values = readSatNumericTokens(record, true, skipEntityId)
  if (values.length < 13) return null
  return {
    xAxis: [values[0]!, values[1]!, values[2]!],
    yAxis: [values[3]!, values[4]!, values[5]!],
    zAxis: [values[6]!, values[7]!, values[8]!],
    translation: [values[9]!, values[10]!, values[11]!],
    scale: values[12]!,
  }
}

/**
 * Resolves the shared body-to-model transform from SAT text.
 *
 * Returns identity when bodies disagree (per-curve ownership is not available
 * in this best-effort text path). When no body references a transform but
 * exactly one transform record exists, that transform is used.
 *
 * @param satText - Plain SAT/ASM text payload.
 */
export function acdbAcisSatModelSpaceTransform(
  satText: string
): AcDbAcisAffineTransform {
  const identity = acdbAcisIdentityTransform()
  const skipEntityId = satVersionFromText(satText) >= 700
  const byIndex = indexSatRecords(splitSatRecords(satText))
  const bodyTransforms: AcDbAcisAffineTransform[] = []

  for (const record of byIndex) {
    if (record == null || !/(?:^|\s)body\b/.test(record)) continue
    const pointers = [...record.matchAll(/\$(-?\d+)/g)].map(match =>
      Number(match[1]),
    )
    for (const pointer of pointers) {
      if (pointer < 0) continue
      const target = byIndex[pointer]
      if (target == null) continue
      const transform = parseSatTransform(target, skipEntityId)
      if (transform != null) {
        bodyTransforms.push(transform)
        break
      }
    }
  }

  if (bodyTransforms.length === 0) {
    const transforms: AcDbAcisAffineTransform[] = []
    for (const record of byIndex) {
      if (record == null) continue
      const transform = parseSatTransform(record, skipEntityId)
      if (transform != null) transforms.push(transform)
    }
    return transforms.length === 1 ? transforms[0]! : identity
  }

  const first = bodyTransforms[0]!
  for (let i = 1; i < bodyTransforms.length; i++) {
    if (!acdbAcisTransformsEqual(bodyTransforms[i]!, first)) {
      return identity
    }
  }
  return first
}

/** Parses a `straight-curve` SAT record into start/end segment endpoints. */
function parseStraightCurve(
  record: string,
  skipEntityId = false
): [AcDbAcisVec3, AcDbAcisVec3] | null {
  if (!record.includes('straight-curve')) {
    return null
  }
  const values = readSatNumericTokens(record, true, skipEntityId)
  if (values.length < 6) {
    return null
  }
  const ox = values[0]!
  const oy = values[1]!
  const oz = values[2]!
  const dx = values[3]!
  const dy = values[4]!
  const dz = values[5]!
  return [
    [ox, oy, oz],
    [ox + dx, oy + dy, oz + dz],
  ]
}

/** Parses an `ellipse-curve` SAT record into analytic curve parameters. */
function parseEllipseCurve(
  record: string,
  skipEntityId = false
): AcDbAcisEllipseCurveParams | null {
  if (!record.includes('ellipse-curve')) {
    return null
  }
  const values = readSatNumericTokens(record, true, skipEntityId)
  if (values.length < 10) {
    return null
  }
  return {
    kind: 'ellipse',
    center: [values[0]!, values[1]!, values[2]!],
    normal: [values[3]!, values[4]!, values[5]!],
    majorAxis: [values[6]!, values[7]!, values[8]!],
    ratio: values[9]!,
  }
}

/**
 * Extract wireframe segments from a SAT text stream by matching common curve
 * records. This is a fallback when SAB decoding is unavailable.
 *
 * Curve geometry is sampled in body space, then mapped through the shared body
 * `transform` when one can be resolved.
 *
 * @param satText - Plain SAT/ASM text payload.
 * @returns Flat `Float32Array` of line-segment endpoint pairs (`[x,y,z,x,y,z,...]`).
 */
export function acdbAcisWireframeSegmentsFromSatText(satText: string): Float32Array {
  const segments: number[] = []
  if (!satText || satText.trim().length === 0) {
    return new Float32Array(0)
  }

  const skipEntityId = satVersionFromText(satText) >= 700
  for (const record of splitSatRecords(satText)) {
    const straight = parseStraightCurve(record, skipEntityId)
    if (straight !== null) {
      pushSegment(segments, straight[0], straight[1])
      continue
    }

    const ellipse = parseEllipseCurve(record, skipEntityId)
    if (ellipse !== null) {
      const arc = acdbSampleAcisEllipseArc(ellipse, 0, Math.PI * 2, DEFAULT_ELLIPSE_SAMPLES)
      for (let i = 1; i < arc.length; i++) {
        pushSegment(segments, arc[i - 1]!, arc[i]!)
      }
    }
  }

  if (segments.length === 0) {
    return new Float32Array(0)
  }
  // Transform in f64 before packing so large body-space coords (common in ASM
  // REGION payloads) keep precision through the body-to-model transform.
  const transform = acdbAcisSatModelSpaceTransform(satText)
  if (!acdbAcisTransformIsIdentity(transform)) {
    for (let i = 0; i + 2 < segments.length; i += 3) {
      const mapped = acdbAcisTransformPoint(
        [segments[i]!, segments[i + 1]!, segments[i + 2]!],
        transform,
      )
      segments[i] = mapped[0]
      segments[i + 1] = mapped[1]
      segments[i + 2] = mapped[2]
    }
  }
  return new Float32Array(segments)
}
