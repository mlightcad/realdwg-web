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
    const model = acdbBuildAcisModel(acdbParseAcisSab(moved))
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
