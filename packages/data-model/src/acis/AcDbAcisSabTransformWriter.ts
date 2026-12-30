import type { AcGeMatrix3d } from '@mlightcad/geometry-engine'

import { acdbBuildAcisModel } from './AcDbAcisEntities.js'
import {
  type AcDbAcisSabData,
  type AcDbAcisSabRecord,
  AcDbAcisSabTag,
  type AcDbAcisSabToken,
  type AcDbAcisSabVector,
  acdbIsAcisSabDataEndMarker,
  acdbParseAcisSab
} from './AcDbAcisSab.js'
import { acdbSerializeAcisSab } from './AcDbAcisSabWriter.js'

const VECTOR_TAGS = new Set<number>([
  AcDbAcisSabTag.LocationVec,
  AcDbAcisSabTag.DirectionVec
])

const RIGID_TOLERANCE = 1e-9
const SNAP_TO_ZERO = 1e-15
const HISTORY_BEGIN_MARKER = 'Begin-of-ACIS-History-data'
/** SAB header flag bit set when the stream carries a history section. */
const HAS_HISTORY_FLAG = 1

interface RigidMotion {
  readonly axes: readonly [
    AcDbAcisSabVector,
    AcDbAcisSabVector,
    AcDbAcisSabVector
  ]
  readonly translation: AcDbAcisSabVector
}

/** Raised when a SAB payload cannot safely receive a rigid transform. */
export class AcDbAcisSabTransformError extends Error {
  override readonly name = 'AcDbAcisSabTransformError'

  constructor(message: string) {
    super(message)
    Object.setPrototypeOf(this, AcDbAcisSabTransformError.prototype)
  }
}

const dot = (a: AcDbAcisSabVector, b: AcDbAcisSabVector): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const cross = (
  a: AcDbAcisSabVector,
  b: AcDbAcisSabVector
): AcDbAcisSabVector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]

const rotate = (
  axes: RigidMotion['axes'],
  vector: AcDbAcisSabVector
): AcDbAcisSabVector => [
  axes[0][0] * vector[0] + axes[1][0] * vector[1] + axes[2][0] * vector[2],
  axes[0][1] * vector[0] + axes[1][1] * vector[1] + axes[2][1] * vector[2],
  axes[0][2] * vector[0] + axes[1][2] * vector[1] + axes[2][2] * vector[2]
]

function rigidMotionFromMatrix(matrix: AcGeMatrix3d): RigidMotion {
  const e = matrix.elements
  const near = (a: number, b: number) => Math.abs(a - b) <= RIGID_TOLERANCE
  if (
    !near(e[3]!, 0) ||
    !near(e[7]!, 0) ||
    !near(e[11]!, 0) ||
    !near(e[15]!, 1)
  ) {
    throw new AcDbAcisSabTransformError(
      'scaling, reflection, shear, and perspective are not supported'
    )
  }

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
    throw new AcDbAcisSabTransformError(
      'scaling, reflection, and shear are not supported'
    )
  }
  return {
    axes: [x, y, z],
    translation: [e[12]!, e[13]!, e[14]!]
  }
}

function hasRotation(axes: RigidMotion['axes']): boolean {
  const identity: RigidMotion['axes'] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ]
  return axes.some((axis, i) =>
    axis.some(
      (value, j) => Math.abs(value - (identity[i]![j] ?? 0)) > RIGID_TOLERANCE
    )
  )
}

/** Sets the leading rotate/no_rotate bool tag when a typed transform has one. */
function setTypedRotateFlag(
  tokens: AcDbAcisSabToken[],
  rotate: boolean
): void {
  if (!rotate) return
  const index = tokens.findIndex(
    token =>
      token.tag === AcDbAcisSabTag.BoolTrue ||
      token.tag === AcDbAcisSabTag.BoolFalse
  )
  if (index < 0) return
  tokens[index] = {
    tag: AcDbAcisSabTag.BoolTrue,
    value: true
  }
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new AcDbAcisSabTransformError('the transform is not finite')
  }
  return Math.abs(value) < SNAP_TO_ZERO ? '0' : String(value)
}

function transformedValues(
  values: readonly number[],
  motion: RigidMotion
): number[] {
  const oldAxes: RigidMotion['axes'] = [
    [values[0]!, values[1]!, values[2]!],
    [values[3]!, values[4]!, values[5]!],
    [values[6]!, values[7]!, values[8]!]
  ]
  const axes: RigidMotion['axes'] = [
    rotate(motion.axes, oldAxes[0]),
    rotate(motion.axes, oldAxes[1]),
    rotate(motion.axes, oldAxes[2])
  ]
  const origin = rotate(motion.axes, [values[9]!, values[10]!, values[11]!])
  return [
    ...axes.flat(),
    origin[0] + motion.translation[0],
    origin[1] + motion.translation[1],
    origin[2] + motion.translation[2],
    values[12]!
  ]
}

function composeLiteralTransform(
  record: AcDbAcisSabRecord,
  tokenIndex: number,
  motion: RigidMotion
): AcDbAcisSabRecord {
  const token = record.tokens[tokenIndex]!
  if (typeof token.value !== 'string') {
    throw new AcDbAcisSabTransformError('the literal transform is malformed')
  }
  const fields = token.value.trim().split(/\s+/)
  const values = fields.slice(0, 13).map(Number)
  if (values.length < 13 || values.some(value => !Number.isFinite(value))) {
    throw new AcDbAcisSabTransformError('the literal transform is malformed')
  }
  const nextValues = transformedValues(values, motion)
  const next = nextValues.map(formatNumber)
  const flags = fields.slice(13)
  const composedAxes: RigidMotion['axes'] = [
    [nextValues[0]!, nextValues[1]!, nextValues[2]!],
    [nextValues[3]!, nextValues[4]!, nextValues[5]!],
    [nextValues[6]!, nextValues[7]!, nextValues[8]!]
  ]
  if (hasRotation(composedAxes)) {
    const rotationFlag = flags.findIndex(
      flag => flag === 'rotate' || flag === 'no_rotate'
    )
    if (rotationFlag >= 0) flags[rotationFlag] = 'rotate'
  }
  const trailingSpace = token.value.endsWith(' ') ? ' ' : ''
  const tokens = record.tokens.slice()
  tokens[tokenIndex] = {
    ...token,
    value: `${next.join(' ')} ${flags.join(' ')}${trailingSpace}`
  }
  return { ...record, tokens }
}

function composeTypedTransform(
  record: AcDbAcisSabRecord,
  motion: RigidMotion
): AcDbAcisSabRecord {
  const vectorIndexes = record.tokens
    .map((token, index) => (VECTOR_TAGS.has(token.tag) ? index : -1))
    .filter(index => index >= 0)
  if (vectorIndexes.length < 4) {
    throw new AcDbAcisSabTransformError(
      'the body transform record is malformed'
    )
  }

  const tokens = record.tokens.slice()
  const composedAxes: AcDbAcisSabVector[] = []
  for (let i = 0; i < 3; i++) {
    const index = vectorIndexes[i]!
    const value = tokens[index]!.value
    if (!isSabVector(value)) {
      throw new AcDbAcisSabTransformError(
        'the body transform record is malformed'
      )
    }
    const nextAxis = rotate(motion.axes, value)
    composedAxes.push(nextAxis)
    tokens[index] = {
      ...tokens[index]!,
      value: nextAxis
    }
  }
  const translationIndex = vectorIndexes[3]!
  const translation = tokens[translationIndex]!.value
  if (!isSabVector(translation)) {
    throw new AcDbAcisSabTransformError(
      'the body transform record is malformed'
    )
  }
  const moved = rotate(motion.axes, translation)
  tokens[translationIndex] = {
    ...tokens[translationIndex]!,
    value: [
      moved[0] + motion.translation[0],
      moved[1] + motion.translation[1],
      moved[2] + motion.translation[2]
    ]
  }
  setTypedRotateFlag(tokens, hasRotation([
    composedAxes[0]!,
    composedAxes[1]!,
    composedAxes[2]!
  ]))
  return { ...record, tokens }
}

function isSabVector(
  value: AcDbAcisSabToken['value']
): value is AcDbAcisSabVector {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(component => typeof component === 'number')
  )
}

function composeTransformRecord(
  record: AcDbAcisSabRecord,
  motion: RigidMotion
): AcDbAcisSabRecord {
  const literalIndex = record.tokens.findIndex(
    token => token.tag === AcDbAcisSabTag.LiteralStr
  )
  if (literalIndex >= 0) {
    return composeLiteralTransform(record, literalIndex, motion)
  }
  return composeTypedTransform(record, motion)
}

function createLiteralTransform(motion: RigidMotion): AcDbAcisSabRecord {
  const values = [...motion.axes.flat(), ...motion.translation, 1].map(
    formatNumber
  )
  const rotation = hasRotation(motion.axes) ? 'rotate' : 'no_rotate'
  return {
    type: 'transform',
    tokens: [
      { tag: AcDbAcisSabTag.EntityType, value: 'transform' },
      { tag: AcDbAcisSabTag.Pointer, value: -1 },
      { tag: AcDbAcisSabTag.Int, value: -1 },
      {
        tag: AcDbAcisSabTag.LiteralStr,
        value: `${values.join(' ')} ${rotation} no_reflect no_shear `
      }
    ]
  }
}

function replaceBodyTransformPointer(
  body: AcDbAcisSabRecord,
  index: number
): AcDbAcisSabRecord {
  const pointerIndexes = body.tokens
    .map((token, tokenIndex) =>
      token.tag === AcDbAcisSabTag.Pointer ? tokenIndex : -1
    )
    .filter(tokenIndex => tokenIndex >= 0)
  if (pointerIndexes.length < 4) {
    throw new AcDbAcisSabTransformError('a body has no transform pointer slot')
  }
  const pointerIndex = pointerIndexes[pointerIndexes.length - 1]!
  const pointer = body.tokens[pointerIndex]!
  if (typeof pointer.value !== 'number' || pointer.value >= 0) {
    throw new AcDbAcisSabTransformError(
      'a body transform pointer cannot be replaced safely'
    )
  }
  const tokens = body.tokens.slice()
  tokens[pointerIndex] = { ...pointer, value: index }
  return { ...body, tokens }
}

/**
 * Applies a rigid motion to SAB body transforms and serializes the result.
 *
 * Existing literal-string and typed-vector transforms are composed in place.
 * Bodies without a transform receive a new literal-string transform record.
 * Unsupported SAB tags or record layouts fail explicitly.
 *
 * @param data - Parsed SAB payload.
 * @param matrix - Rigid motion to compose into every body.
 * @returns A new transformed SAB payload.
 */
export function acdbAcisApplyRigidTransformToSab(
  data: Uint8Array,
  matrix: AcGeMatrix3d
): Uint8Array {
  const motion = rigidMotionFromMatrix(matrix)
  const sab = acdbParseAcisSab(data)
  if (
    sab.records.length === 0 ||
    !acdbIsAcisSabDataEndMarker(sab.records[sab.records.length - 1]!.type)
  ) {
    throw new AcDbAcisSabTransformError('the SAB data-end marker is missing')
  }

  const model = acdbBuildAcisModel(sab)
  if (model.bodies.length === 0) {
    throw new AcDbAcisSabTransformError('the SAB payload has no body')
  }

  const endMarker = sab.records[sab.records.length - 1]!
  const records = sab.records.slice(0, -1)
  const transformed = new Set<number>()

  for (const body of model.bodies) {
    const transforms = body.refs.filter(ref => ref?.type === 'transform')
    if (transforms.length > 1) {
      throw new AcDbAcisSabTransformError(
        'a body references multiple transform records'
      )
    }
    const transform = transforms[0]
    if (transform) {
      if (!transformed.has(transform.index)) {
        records[transform.index] = composeTransformRecord(
          transform.record,
          motion
        )
        transformed.add(transform.index)
      }
      continue
    }

    if (sab.header.signature !== 'ACIS BinaryFile') {
      throw new AcDbAcisSabTransformError(
        'adding a transform to this SAB signature is not supported'
      )
    }
    const transformIndex = records.length
    records.push(createLiteralTransform(motion))
    records[body.index] = replaceBodyTransformPointer(
      body.record,
      transformIndex
    )
  }

  if (endMarker.type !== HISTORY_BEGIN_MARKER) {
    records.push(endMarker)
    return acdbSerializeAcisSab({ ...sab, records })
  }

  // Parsing stops at the history-start marker, so the history section cannot be
  // written back. Close the stream with a real terminator, and stop the header
  // from announcing history or a record count that included it (0 = unknown).
  records.push(createEndMarker(sab))
  return acdbSerializeAcisSab({
    header: {
      ...sab.header,
      numRecords: 0,
      flags: sab.header.flags & ~HAS_HISTORY_FLAG
    },
    records
  })
}

/** Creates the terminator matching the stream flavor (ASM or plain ACIS). */
function createEndMarker(sab: AcDbAcisSabData): AcDbAcisSabRecord {
  const isAsm =
    sab.header.signature === 'ASM BinaryFile4' ||
    sab.records[0]?.type === 'asmheader'
  const type = isAsm ? 'End-of-ASM-data' : 'End-of-ACIS-data'
  return { type, tokens: [{ tag: AcDbAcisSabTag.EntityType, value: type }] }
}
