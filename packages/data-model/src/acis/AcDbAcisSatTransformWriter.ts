/**
 * Applies a rigid body transform to ACIS SAT text without touching geometry.
 *
 * Each SAT `body` points at an optional `transform` entity that maps body
 * space into model space (`p' = scale * (x*px + y*py + z*pz) + translation`).
 * Composing a rotation and translation into that entity moves the whole solid
 * and keeps every curve, surface and point record bit-for-bit intact.
 *
 * Only rigid motions (rotation + translation) are written. Scaling,
 * reflection and shear are rejected: the meaning of the `scale` field next to
 * non-unit axes differs between ACIS readers, so writing it could silently
 * change the geometry.
 */

import type { AcGeMatrix3d } from '@mlightcad/geometry-engine'

import type { AcDbAcisSabVector } from './AcDbAcisSab.js'

/** Raised when SAT text cannot safely receive a body transform. */
export class AcDbAcisSatTransformError extends Error {
  override readonly name = 'AcDbAcisSatTransformError'

  constructor(message: string) {
    super(message)
    // The package compiles to ES5, where subclassing Error loses the prototype.
    Object.setPrototypeOf(this, AcDbAcisSatTransformError.prototype)
  }
}

/**
 * The only SAT version written. AutoCAD saves `400 N 1 0` even for ASM
 * payloads: a `body` record has four `$` pointers (attribute, lump, wire,
 * transform) and a `transform` record has no entity-id field. Other versions
 * add fields (for example an id after the attribute pointer), so they are
 * rejected instead of guessed.
 */
const SUPPORTED_SAT_VERSION = 400
const BODY_POINTER_COUNT = 4

const RIGID_TOLERANCE = 1e-9
const SNAP_TO_ZERO = 1e-15
const END_MARKER = 'End-of-ACIS-data'

interface RigidMotion {
  /** Images of the unit X, Y and Z axes. */
  readonly axes: readonly [
    AcDbAcisSabVector,
    AcDbAcisSabVector,
    AcDbAcisSabVector
  ]
  readonly translation: AcDbAcisSabVector
}

interface SatRecord {
  /** Index of the `#`-delimited part in the split text. */
  partIndex: number
  text: string
  /** Pointer index other records use to reference this one. */
  pointerIndex: number
}

const dot = (a: AcDbAcisSabVector, b: AcDbAcisSabVector) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const cross = (
  a: AcDbAcisSabVector,
  b: AcDbAcisSabVector
): AcDbAcisSabVector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]

/** Applies the rotation whose columns are `axes` to `v`. */
const rotate = (
  axes: RigidMotion['axes'],
  v: AcDbAcisSabVector
): AcDbAcisSabVector => [
  axes[0][0] * v[0] + axes[1][0] * v[1] + axes[2][0] * v[2],
  axes[0][1] * v[0] + axes[1][1] * v[1] + axes[2][1] * v[2],
  axes[0][2] * v[0] + axes[1][2] * v[1] + axes[2][2] * v[2]
]

/**
 * Extracts the rotation and translation of a rigid matrix.
 *
 * @param matrix - Candidate transformation.
 * @returns The motion, or `undefined` when the matrix scales, reflects,
 * shears or projects.
 */
function rigidMotionFromMatrix(matrix: AcGeMatrix3d): RigidMotion | undefined {
  const e = matrix.elements
  const near = (a: number, b: number) => Math.abs(a - b) <= RIGID_TOLERANCE
  if (!near(e[3]!, 0) || !near(e[7]!, 0) || !near(e[11]!, 0)) return undefined
  if (!near(e[15]!, 1)) return undefined
  const x: AcDbAcisSabVector = [e[0]!, e[1]!, e[2]!]
  const y: AcDbAcisSabVector = [e[4]!, e[5]!, e[6]!]
  const z: AcDbAcisSabVector = [e[8]!, e[9]!, e[10]!]
  if (
    !near(dot(x, x), 1) ||
    !near(dot(y, y), 1) ||
    !near(dot(z, z), 1) ||
    !near(dot(x, y), 0) ||
    !near(dot(x, z), 0) ||
    !near(dot(y, z), 0) ||
    dot(cross(x, y), z) <= 0
  ) {
    return undefined
  }
  return { axes: [x, y, z], translation: [e[12]!, e[13]!, e[14]!] }
}

function isIdentity(motion: RigidMotion): boolean {
  const unit: AcDbAcisSabVector[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ]
  return (
    motion.axes.every((axis, i) =>
      axis.every((value, j) => Math.abs(value - unit[i]![j]!) <= 1e-12)
    ) && motion.translation.every(value => Math.abs(value) <= 1e-12)
  )
}

/** Whether `axes` are the unit axes, i.e. the transform has no rotation. */
const hasRotation = (axes: readonly (readonly number[])[]): boolean =>
  axes.some((axis, i) => axis.some((value, j) => value !== (i === j ? 1 : 0)))

const format = (value: number): string => {
  if (!Number.isFinite(value)) {
    throw new AcDbAcisSatTransformError('The transform is not finite')
  }
  return Math.abs(value) < SNAP_TO_ZERO ? '0' : String(value)
}

const hasToken = (text: string, token: string) =>
  new RegExp(`(?:^|\\s)${token}(?:\\s|$)`).test(text)

function checkVersion(satText: string): void {
  const version = Number(/^\s*(\d+)\s/.exec(satText)?.[1])
  if (version !== SUPPORTED_SAT_VERSION) {
    throw new AcDbAcisSatTransformError(
      `SAT version ${Number.isFinite(version) ? version : 'unknown'} is not supported; only version ${SUPPORTED_SAT_VERSION} can be transformed`
    )
  }
}

/** Indexes records like the SAT readers: explicit `-N` prefix, else order. */
function readRecords(parts: readonly string[]): SatRecord[] {
  const records: SatRecord[] = []
  parts.forEach((part, partIndex) => {
    const text = part.trim()
    if (text.length === 0) return
    const explicit = /^-(\d+)\b/.exec(text)
    records.push({
      partIndex,
      text,
      pointerIndex: explicit ? Number(explicit[1]) : records.length
    })
  })
  return records
}

/** Replaces the whitespace-trimmed body of `part` with `text`. */
function replaceText(part: string, text: string): string {
  const lead = /^\s*/.exec(part)![0]
  const trail = /\s*$/.exec(part)![0]
  return `${lead}${text}${trail}`
}

/**
 * Bumps the SAT header's saved-record count when new entity records are added.
 *
 * Per the ACIS save-file format, a non-zero second header integer is the total
 * number of saved data records; readers may stop after that many and only
 * require an end marker when the count is zero. DWG-sourced SAT often omits
 * the end marker and relies on this count, so leaving it stale would drop a
 * newly inserted `transform`.
 */
function bumpSavedRecordCount(satText: string, added: number): string {
  if (added <= 0) return satText
  return satText.replace(
    /^(\s*\d+)\s+(\d+)(\s+\d+\s+\d+)/,
    (match, version, count, rest) => {
      const n = Number(count)
      if (n === 0) return match
      return `${version} ${n + added}${rest}`
    }
  )
}

/**
 * Composes `motion` after the transform at `record` and returns its new text.
 */
function composeIntoTransformRecord(
  record: SatRecord,
  motion: RigidMotion
): string {
  const tokens = record.text.split(/\s+/)
  const at = tokens.indexOf('transform')
  const first = at + 2
  const values = tokens.slice(first, first + 13).map(Number)
  if (
    at < 0 ||
    !tokens[at + 1]?.startsWith('$') ||
    values.length < 13 ||
    values.some(value => !Number.isFinite(value))
  ) {
    throw new AcDbAcisSatTransformError('A body transform record is malformed')
  }
  const old: AcDbAcisSabVector[] = [
    [values[0]!, values[1]!, values[2]!],
    [values[3]!, values[4]!, values[5]!],
    [values[6]!, values[7]!, values[8]!]
  ]
  const moved = old.map(axis => rotate(motion.axes, axis))
  const origin = rotate(motion.axes, [values[9]!, values[10]!, values[11]!])
  const next = [
    ...moved.flat(),
    origin[0] + motion.translation[0],
    origin[1] + motion.translation[1],
    origin[2] + motion.translation[2],
    values[12]!
  ].map(format)
  tokens.splice(first, 13, ...next)
  const flag = first + 13
  if (tokens[flag] === 'rotate' || tokens[flag] === 'no_rotate') {
    tokens[flag] = hasRotation(moved) ? 'rotate' : 'no_rotate'
  }
  return tokens.join(' ')
}

function newTransformRecord(
  motion: RigidMotion,
  explicitIndex: number | undefined
): string {
  const numbers = [...motion.axes.flat(), ...motion.translation, 1].map(format)
  const flags = [
    hasRotation(motion.axes) ? 'rotate' : 'no_rotate',
    'no_reflect',
    'no_shear'
  ]
  const head =
    explicitIndex === undefined
      ? 'transform $-1'
      : `-${explicitIndex} transform $-1`
  return `${head} ${numbers.join(' ')} ${flags.join(' ')}`
}

/**
 * Composes a rigid motion into every body of a SAT payload.
 *
 * A body that already has a `transform` entity gets the motion composed into
 * it; a body without one receives a new `transform` entity appended before the
 * end marker (or at the end of marker-less DWG text), so no existing pointer
 * changes.
 *
 * @param satText - Plain (decrypted) SAT text.
 * @param matrix - Motion applied to model space after the current transform.
 * @returns The SAT text whose geometry equals the original mapped by `matrix`.
 * @throws {@link AcDbAcisSatTransformError} when the matrix is not a rigid
 * motion, the SAT version or a record layout is unsupported, or the payload
 * has no body.
 */
export function acdbAcisApplyRigidTransformToSat(
  satText: string,
  matrix: AcGeMatrix3d
): string {
  const motion = rigidMotionFromMatrix(matrix)
  if (!motion) {
    throw new AcDbAcisSatTransformError(
      'only rotation and translation can be written; scaling, reflection and shear are not supported'
    )
  }
  if (isIdentity(motion)) return satText

  checkVersion(satText)
  const parts = satText.split('#')
  const records = readRecords(parts)
  const byPointer = new Map(records.map(r => [r.pointerIndex, r]))
  const bodies = records.filter(r => hasToken(r.text, 'body'))
  if (bodies.length === 0) {
    throw new AcDbAcisSatTransformError('the SAT data has no body')
  }
  let end: SatRecord | undefined
  for (const record of records) {
    if (hasToken(record.text, END_MARKER)) end = record
  }
  // DWG-sourced SAT text often has no end marker: it ends with the last
  // record's `#` and a line break.
  const insertAt = end?.partIndex ?? parts.length - 1
  if (!end && parts[insertAt]!.trim().length > 0) {
    throw new AcDbAcisSatTransformError(
      'the SAT data does not end with a record'
    )
  }

  const eol = satText.includes('\r\n') ? '\r\n' : '\n'
  const updated = new Map<number, string>()
  const composed = new Set<number>()
  const added: string[] = []
  // Records are numbered by position, or carry an explicit `-N` prefix. The
  // end marker is never referenced, so new records take its place.
  const explicit = records.some(r => /^-\d+\b/.test(r.text))
  let nextPointer = explicit
    ? Math.max(...records.filter(r => r !== end).map(r => r.pointerIndex)) + 1
    : end
      ? records.indexOf(end)
      : records.length

  for (const body of bodies) {
    const afterBody = body.text.slice(body.text.search(/(?:^|\s)body(?:\s|$)/))
    const pointers = afterBody.match(/\$-?\d+/g) ?? []
    if (pointers.length !== BODY_POINTER_COUNT) {
      throw new AcDbAcisSatTransformError(
        'a body record has an unexpected layout'
      )
    }
    const target = Number(pointers[pointers.length - 1]!.slice(1))
    if (target >= 0) {
      const transform = byPointer.get(target)
      if (!transform || !hasToken(transform.text, 'transform')) {
        throw new AcDbAcisSatTransformError(
          'a body points at a missing transform record'
        )
      }
      if (!composed.has(target)) {
        composed.add(target)
        updated.set(
          transform.partIndex,
          composeIntoTransformRecord(transform, motion)
        )
      }
      continue
    }
    const pointer = nextPointer++
    added.push(newTransformRecord(motion, explicit ? pointer : undefined))
    const bodyText = updated.get(body.partIndex) ?? body.text
    const lastPointer = [...bodyText.matchAll(/\$-?\d+/g)].pop()!
    updated.set(
      body.partIndex,
      `${bodyText.slice(0, lastPointer.index)}$${pointer}${bodyText.slice(
        lastPointer.index + lastPointer[0].length
      )}`
    )
  }

  const out = parts.map((part, index) => {
    const text = updated.get(index)
    return text === undefined ? part : replaceText(part, text)
  })
  if (added.length > 0) {
    out.splice(insertAt, 0, added.map(record => `${eol}${record} `).join('#'))
  }
  return bumpSavedRecordCount(out.join('#'), added.length)
}
