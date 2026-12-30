import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { AcGeMatrix3d } from '@mlightcad/geometry-engine'

import {
  acdbBuildAcisModel,
  acdbParseAcisSab,
  AcDbAcisSabTag,
  type AcDbAcisSabData
} from '../src/acis/index.js'
import {
  acdbAcisTransformFromBody,
  acdbAcisTransformPoint
} from '../src/acis/AcDbAcisTransform.js'
import { acdbSerializeAcisSab } from '../src/acis/AcDbAcisSabWriter.js'
import {
  AcDbAcisSabTransformError,
  acdbAcisApplyRigidTransformToSab
} from '../src/acis/AcDbAcisSabTransformWriter.js'

const header: AcDbAcisSabData['header'] = {
  signature: 'ACIS BinaryFile',
  version: 21800,
  numRecords: 0,
  numEntities: 2,
  flags: 12,
  productId: 'test',
  acisVersion: 'ACIS 218.00 NT',
  creationDate: 'test-date',
  unitsInMm: 1,
  resTol: 1e-6,
  norTol: 1e-10
}

function bodyRecord(
  transformPointer: number
): AcDbAcisSabData['records'][number] {
  return {
    type: 'body',
    tokens: [
      { tag: AcDbAcisSabTag.EntityType, value: 'body' },
      { tag: AcDbAcisSabTag.Pointer, value: -1 },
      { tag: AcDbAcisSabTag.Int, value: -1 },
      { tag: AcDbAcisSabTag.Pointer, value: -1 },
      { tag: AcDbAcisSabTag.Pointer, value: -1 },
      { tag: AcDbAcisSabTag.Pointer, value: transformPointer }
    ]
  }
}

function endRecord(): AcDbAcisSabData['records'][number] {
  return {
    type: 'End-of-ACIS-data',
    tokens: [{ tag: AcDbAcisSabTag.EntityType, value: 'End-of-ACIS-data' }]
  }
}

function bareBodySab(signature = header.signature): Uint8Array {
  return acdbSerializeAcisSab({
    header: { ...header, signature },
    records: [bodyRecord(-1), endRecord()]
  })
}

describe('acdbAcisApplyRigidTransformToSab', () => {
  it('composes motion into an existing literal transform', () => {
    const bytes = new Uint8Array(
      readFileSync(join(__dirname, 'fixtures', 'acis-cube.sab'))
    )
    const moved = acdbAcisApplyRigidTransformToSab(
      bytes,
      new AcGeMatrix3d().makeTranslation(1, 2, 3)
    )
    const model = acdbBuildAcisModel(acdbParseAcisSab(moved))
    const transform = acdbAcisTransformFromBody(model.bodies[0]!)

    expect(acdbAcisTransformPoint([0, 0, 0], transform)).toEqual([
      1.5, 2.5, 3.5
    ])
    expect(bytes).toEqual(
      new Uint8Array(readFileSync(join(__dirname, 'fixtures', 'acis-cube.sab')))
    )
  })

  it('composes rotation into an existing literal transform', () => {
    const bytes = new Uint8Array(
      readFileSync(join(__dirname, 'fixtures', 'acis-cube.sab'))
    )
    const moved = acdbAcisApplyRigidTransformToSab(
      bytes,
      new AcGeMatrix3d().makeRotationZ(Math.PI / 2)
    )
    const parsed = acdbParseAcisSab(moved)
    const literal = parsed.records
      .find(record => record.type === 'transform')
      ?.tokens.find(token => token.tag === AcDbAcisSabTag.LiteralStr)
    expect(typeof literal?.value).toBe('string')
    const fields = String(literal?.value)
      .trim()
      .split(/\s+/)
    expect(fields).toContain('rotate')
    expect(fields).not.toContain('no_rotate')

    const model = acdbBuildAcisModel(parsed)
    const transform = acdbAcisTransformFromBody(model.bodies[0]!)

    const point = acdbAcisTransformPoint([0, 0, 0], transform)
    expect(point[0]).toBeCloseTo(-0.5)
    expect(point[1]).toBeCloseTo(0.5)
    expect(point[2]).toBeCloseTo(0.5)
  })

  it('adds a transform record when the body has no transform', () => {
    const moved = acdbAcisApplyRigidTransformToSab(
      bareBodySab(),
      new AcGeMatrix3d().makeTranslation(3, 4, 5)
    )
    const model = acdbBuildAcisModel(acdbParseAcisSab(moved))
    const transform = acdbAcisTransformFromBody(model.bodies[0]!)

    expect(model.nodesOfType('transform')).toHaveLength(1)
    expect(acdbAcisTransformPoint([0, 0, 0], transform)).toEqual([3, 4, 5])
  })

  it('flips typed transform no_rotate to rotate when composing a rotation', () => {
    const sab: AcDbAcisSabData = {
      header,
      records: [
        bodyRecord(1),
        {
          type: 'transform',
          tokens: [
            { tag: AcDbAcisSabTag.EntityType, value: 'transform' },
            { tag: AcDbAcisSabTag.Pointer, value: -1 },
            { tag: AcDbAcisSabTag.Int, value: -1 },
            { tag: AcDbAcisSabTag.DirectionVec, value: [1, 0, 0] },
            { tag: AcDbAcisSabTag.DirectionVec, value: [0, 1, 0] },
            { tag: AcDbAcisSabTag.DirectionVec, value: [0, 0, 1] },
            { tag: AcDbAcisSabTag.LocationVec, value: [0, 0, 0] },
            { tag: AcDbAcisSabTag.Double, value: 1 },
            { tag: AcDbAcisSabTag.BoolFalse, value: false },
            { tag: AcDbAcisSabTag.BoolFalse, value: false },
            { tag: AcDbAcisSabTag.BoolFalse, value: false }
          ]
        },
        endRecord()
      ]
    }
    const moved = acdbAcisApplyRigidTransformToSab(
      acdbSerializeAcisSab(sab),
      new AcGeMatrix3d().makeRotationZ(Math.PI / 2)
    )
    const transform = acdbParseAcisSab(moved).records[1]!
    const rotateFlag = transform.tokens.find(
      token =>
        token.tag === AcDbAcisSabTag.BoolTrue ||
        token.tag === AcDbAcisSabTag.BoolFalse
    )

    expect(rotateFlag?.tag).toBe(AcDbAcisSabTag.BoolTrue)
    expect(rotateFlag?.value).toBe(true)
    const model = acdbBuildAcisModel(acdbParseAcisSab(moved))
    const point = acdbAcisTransformPoint(
      [1, 0, 0],
      acdbAcisTransformFromBody(model.bodies[0]!)
    )
    expect(point[0]).toBeCloseTo(0)
    expect(point[1]).toBeCloseTo(1)
    expect(point[2]).toBeCloseTo(0)
  })

  // Parsing stops at the history-start marker, so the history section is not
  // available for writing. The output must still be a terminated stream.
  it.each([
    { name: 'ACIS', asmHeader: false, endMarker: 'End-of-ACIS-data' },
    { name: 'ASM', asmHeader: true, endMarker: 'End-of-ASM-data' }
  ])(
    'drops the history section and writes the $name end marker',
    ({ asmHeader, endMarker }) => {
      const historyMarker = 'Begin-of-ACIS-History-data'
      const asmHeaderRecord: AcDbAcisSabData['records'][number] = {
        type: 'asmheader',
        tokens: [
          { tag: AcDbAcisSabTag.EntityType, value: 'asmheader' },
          { tag: AcDbAcisSabTag.Pointer, value: -1 },
          { tag: AcDbAcisSabTag.Int, value: -1 },
          { tag: AcDbAcisSabTag.Str, value: '208.0.4.7009' }
        ]
      }
      const source = acdbSerializeAcisSab({
        header: { ...header, numRecords: 9, flags: 13 },
        records: [
          ...(asmHeader ? [asmHeaderRecord] : []),
          bodyRecord(-1),
          {
            type: historyMarker,
            tokens: [{ tag: AcDbAcisSabTag.EntityType, value: historyMarker }]
          },
          bodyRecord(-1),
          endRecord()
        ]
      })
      const moved = acdbParseAcisSab(
        acdbAcisApplyRigidTransformToSab(
          source,
          new AcGeMatrix3d().makeTranslation(3, 4, 5)
        )
      )

      expect(moved.records.map(record => record.type)).toEqual([
        ...(asmHeader ? ['asmheader'] : []),
        'body',
        'transform',
        endMarker
      ])
      expect(moved.header.flags).toBe(12)
      expect(moved.header.numRecords).toBe(0)
      const model = acdbBuildAcisModel(moved)
      expect(
        acdbAcisTransformPoint(
          [0, 0, 0],
          acdbAcisTransformFromBody(model.bodies[0]!)
        )
      ).toEqual([3, 4, 5])
    }
  )

  it('rejects non-rigid transformations', () => {
    expect(() =>
      acdbAcisApplyRigidTransformToSab(
        bareBodySab(),
        new AcGeMatrix3d().makeScale(2, 2, 2)
      )
    ).toThrow(AcDbAcisSabTransformError)
  })

  it('rejects adding transforms to unsupported SAB signatures', () => {
    expect(() =>
      acdbAcisApplyRigidTransformToSab(
        bareBodySab('ASM BinaryFile4'),
        new AcGeMatrix3d().makeTranslation(1, 0, 0)
      )
    ).toThrow('adding a transform to this SAB signature is not supported')
  })
})
