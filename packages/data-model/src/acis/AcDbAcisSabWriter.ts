import {
  type AcDbAcisSabData,
  type AcDbAcisSabRecord,
  AcDbAcisSabTag,
  type AcDbAcisSabToken,
  type AcDbAcisSabTokenValue,
  type AcDbAcisSabVector
} from './AcDbAcisSab.js'

const DATA_END_MARKERS = new Set([
  'End-of-ACIS-data',
  'End-of-ASM-data',
  'End-of-ACIS-History-data'
])

function encodeLatin1(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length)
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code > 0xff) {
      throw new RangeError('SAB: string contains non-Latin-1 characters')
    }
    bytes[i] = code
  }
  return bytes
}

class AcDbAcisSabByteWriter {
  private bytes = new Uint8Array(1024)
  private offset = 0
  private view = new DataView(this.bytes.buffer)

  writeByte(value: number): void {
    this.ensureCapacity(1)
    this.bytes[this.offset++] = value
  }

  writeInt(value: number): void {
    if (!Number.isInteger(value) || value < -0x80000000 || value > 0x7fffffff) {
      throw new RangeError(`SAB: expected an integer, got ${String(value)}`)
    }
    this.ensureCapacity(4)
    this.view.setInt32(this.offset, value, true)
    this.offset += 4
  }

  writeDouble(value: number): void {
    if (!Number.isFinite(value)) {
      throw new RangeError(
        `SAB: expected a finite number, got ${String(value)}`
      )
    }
    this.ensureCapacity(8)
    this.view.setFloat64(this.offset, value, true)
    this.offset += 8
  }

  writeBytes(bytes: Uint8Array): void {
    this.ensureCapacity(bytes.length)
    this.bytes.set(bytes, this.offset)
    this.offset += bytes.length
  }

  toUint8Array(): Uint8Array {
    return this.bytes.slice(0, this.offset)
  }

  private ensureCapacity(additional: number): void {
    const required = this.offset + additional
    if (required <= this.bytes.length) return
    let capacity = this.bytes.length
    while (capacity < required) capacity *= 2
    const bytes = new Uint8Array(capacity)
    bytes.set(this.bytes)
    this.bytes = bytes
    this.view = new DataView(bytes.buffer)
  }
}

function writeTaggedString(
  writer: AcDbAcisSabByteWriter,
  tag: number,
  value: string
): void {
  const bytes = encodeLatin1(value)
  if (bytes.length > 0xff) {
    throw new RangeError('SAB: one-byte string exceeds 255 bytes')
  }
  writer.writeByte(tag)
  writer.writeByte(bytes.length)
  writer.writeBytes(bytes)
}

function writeLiteralString(
  writer: AcDbAcisSabByteWriter,
  value: string
): void {
  const bytes = encodeLatin1(value)
  writer.writeByte(AcDbAcisSabTag.LiteralStr)
  writer.writeInt(bytes.length)
  writer.writeBytes(bytes)
}

function writeEntityType(writer: AcDbAcisSabByteWriter, value: string): void {
  const parts = value.split('-')
  for (let i = 0; i < parts.length - 1; i++) {
    writeTaggedString(writer, AcDbAcisSabTag.EntityTypeEx, parts[i]!)
  }
  writeTaggedString(writer, AcDbAcisSabTag.EntityType, parts[parts.length - 1]!)
}

function isVector(value: AcDbAcisSabTokenValue): value is AcDbAcisSabVector {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(component => typeof component === 'number')
  )
}

function writeToken(
  writer: AcDbAcisSabByteWriter,
  token: AcDbAcisSabToken
): void {
  const value = token.value
  switch (token.tag) {
    case AcDbAcisSabTag.Int:
    case AcDbAcisSabTag.Pointer:
    case AcDbAcisSabTag.Enum:
      if (typeof value !== 'number') {
        throw new RangeError(
          `SAB: tag 0x${token.tag.toString(16)} is not numeric`
        )
      }
      writer.writeByte(token.tag)
      writer.writeInt(value)
      return
    case AcDbAcisSabTag.Double:
    case AcDbAcisSabTag.Unknown0x17:
      if (typeof value !== 'number') {
        throw new RangeError(
          `SAB: tag 0x${token.tag.toString(16)} is not numeric`
        )
      }
      writer.writeByte(token.tag)
      writer.writeDouble(value)
      return
    case AcDbAcisSabTag.Str:
      if (typeof value !== 'string') {
        throw new RangeError('SAB: string token has a non-string value')
      }
      writeTaggedString(writer, token.tag, value)
      return
    case AcDbAcisSabTag.LiteralStr:
      if (typeof value !== 'string') {
        throw new RangeError('SAB: literal-string token has a non-string value')
      }
      writeLiteralString(writer, value)
      return
    case AcDbAcisSabTag.EntityType:
      if (typeof value !== 'string') {
        throw new RangeError('SAB: entity-type token has a non-string value')
      }
      writeEntityType(writer, value)
      return
    case AcDbAcisSabTag.LocationVec:
    case AcDbAcisSabTag.DirectionVec:
      if (!isVector(value)) {
        throw new RangeError('SAB: vector token has a non-vector value')
      }
      writer.writeByte(token.tag)
      for (const component of value) writer.writeDouble(component)
      return
    case AcDbAcisSabTag.BoolTrue:
    case AcDbAcisSabTag.BoolFalse:
    case AcDbAcisSabTag.SubtypeStart:
    case AcDbAcisSabTag.SubtypeEnd:
      writer.writeByte(token.tag)
      return
    default:
      throw new RangeError(
        `SAB: cannot serialize unsupported tag 0x${token.tag.toString(16)}`
      )
  }
}

function writeRecord(
  writer: AcDbAcisSabByteWriter,
  record: AcDbAcisSabRecord
): void {
  for (const token of record.tokens) writeToken(writer, token)
  if (!DATA_END_MARKERS.has(record.type)) {
    writer.writeByte(AcDbAcisSabTag.RecordEnd)
  }
}

/**
 * Serializes a parsed SAB stream, preserving record and token order.
 *
 * Tags not currently decoded by {@link acdbParseAcisSab} are rejected rather
 * than copied with guessed lengths.
 *
 * @param data - Parsed SAB header and records.
 * @returns A new SAB byte stream.
 */
export function acdbSerializeAcisSab(data: AcDbAcisSabData): Uint8Array {
  if (!['ACIS BinaryFile', 'ASM BinaryFile4'].includes(data.header.signature)) {
    throw new RangeError(`SAB: unsupported signature ${data.header.signature}`)
  }
  if (
    data.records.length === 0 ||
    !DATA_END_MARKERS.has(data.records[data.records.length - 1]!.type)
  ) {
    throw new RangeError('SAB: data-end marker must be the final record')
  }

  const writer = new AcDbAcisSabByteWriter()
  writer.writeBytes(encodeLatin1(data.header.signature))
  writer.writeInt(data.header.version)
  writer.writeInt(data.header.numRecords)
  writer.writeInt(data.header.numEntities)
  writer.writeInt(data.header.flags)
  writeTaggedString(writer, AcDbAcisSabTag.Str, data.header.productId)
  writeTaggedString(writer, AcDbAcisSabTag.Str, data.header.acisVersion)
  writeTaggedString(writer, AcDbAcisSabTag.Str, data.header.creationDate)
  writer.writeByte(AcDbAcisSabTag.Double)
  writer.writeDouble(data.header.unitsInMm)
  writer.writeByte(AcDbAcisSabTag.Double)
  writer.writeDouble(data.header.resTol)
  writer.writeByte(AcDbAcisSabTag.Double)
  writer.writeDouble(data.header.norTol)
  for (const record of data.records) writeRecord(writer, record)
  return writer.toUint8Array()
}
