import { AcGePoint3d } from '@mlightcad/geometry-engine'

import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import { AcDbBlockTableRecord, AcDbDatabase } from '../src/database'
import { AcDbLine, AcDbRotatedDimension } from '../src/entity'
import {
  acdbReadDimStyleOverrides,
  acdbWriteDimStyleOverrides
} from '../src/misc'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

const createDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

describe('AcDbRotatedDimension', () => {
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(
      () =>
        new AcDbRotatedDimension(
          new AcGePoint3d(),
          new AcGePoint3d(1, 0, 0),
          new AcGePoint3d(0, 1, 0)
        )
    )
  })

  it('writes the AcDbAlignedDimension section and then the AcDbRotatedDimension marker', () => {
    const db = createDb()

    const rotated = new AcDbRotatedDimension(
      new AcGePoint3d(0, 0, 0),
      new AcGePoint3d(10, 0, 0),
      new AcGePoint3d(5, 2, 0)
    )
    db.tables.blockTable.modelSpace.appendEntity(rotated)

    const dxf = db.dxfOut(undefined, 6) as string
    const aligned = dxf.indexOf('100\nAcDbAlignedDimension\n')
    expect(aligned).toBeGreaterThan(-1)
    expect(dxf.indexOf('100\nAcDbRotatedDimension\n')).toBeGreaterThan(aligned)
  })

  it('round-trips points and DSTYLE overrides through DXF', () => {
    const db = createDb()
    const source = new AcDbRotatedDimension(
      new AcGePoint3d(1, 2, 0),
      new AcGePoint3d(11, 2, 0),
      new AcGePoint3d(5, 6, 0)
    )
    source.rotation = Math.PI / 2
    acdbWriteDimStyleOverrides(source, [{ code: 144, value: 100 }])
    db.tables.blockTable.modelSpace.appendEntity(source)

    const out = new AcDbDxfFiler({ database: db })
    source.dxfOut(out, true)
    const target = new AcDbRotatedDimension(
      new AcGePoint3d(),
      new AcGePoint3d(),
      new AcGePoint3d()
    )
    target.dxfIn(AcDbDxfFiler.fromString(out.toString() + '0\nENDSEC\n'))

    expect(target.xLine1Point).toMatchObject({ x: 1, y: 2 })
    expect(target.xLine2Point).toMatchObject({ x: 11, y: 2 })
    expect(target.rotation).toBeCloseTo(Math.PI / 2)
    expect(acdbReadDimStyleOverrides(target)).toEqual([
      { code: 144, value: 100 }
    ])
  })

  it('returns geometricExtents and updates when dimBlockPosition changes', () => {
    const db = createDb()

    const dimBlock = new AcDbBlockTableRecord()
    dimBlock.name = '*D_ROTATED'
    dimBlock.appendEntity(
      new AcDbLine(new AcGePoint3d(0, 0, 0), new AcGePoint3d(3, 0, 0))
    )
    db.tables.blockTable.add(dimBlock)

    const dim = new AcDbRotatedDimension(
      new AcGePoint3d(0, 0, 0),
      new AcGePoint3d(5, 0, 0),
      new AcGePoint3d(5, 1, 0)
    )
    dim.dimBlockId = '*D_ROTATED'
    dim.dimBlockPosition = new AcGePoint3d(0, 0, 0)
    db.tables.blockTable.modelSpace.appendEntity(dim)

    expect(dim.geometricExtents.max.x).toBeCloseTo(3)

    dim.dimBlockPosition = new AcGePoint3d(10, 20, 0)

    expect(dim.geometricExtents.min).toMatchObject({ x: 10, y: 20, z: 0 })
    expect(dim.geometricExtents.max.x).toBeCloseTo(13)
  })

  it('reads DSTYLE overrides that follow the AcDbRotatedDimension marker', () => {
    // AutoCAD writes a rotated dimension as an AcDbAlignedDimension section
    // followed by a bare AcDbRotatedDimension marker, then the XData.
    const dim = new AcDbRotatedDimension(
      new AcGePoint3d(),
      new AcGePoint3d(),
      new AcGePoint3d()
    )
    // prettier-ignore
    const groups = [
      5, '2A',
      100, 'AcDbEntity', 8, '0',
      100, 'AcDbDimension', 2, '*D1', 10, 0, 20, 5, 30, 0, 70, 32, 3, 'Standard',
      100, 'AcDbAlignedDimension',
      13, 1, 23, 2, 33, 0, 14, 11, 24, 2, 34, 0, 50, 90,
      100, 'AcDbRotatedDimension',
      1001, 'ACAD', 1000, 'DSTYLE', 1002, '{', 1070, 144, 1040, 100, 1002, '}',
      0, 'ENDSEC'
    ]

    dim.dxfIn(AcDbDxfFiler.fromString(groups.join('\n') + '\n'))

    expect(dim.xLine1Point).toMatchObject({ x: 1, y: 2 })
    expect(dim.xLine2Point).toMatchObject({ x: 11, y: 2 })
    expect(dim.rotation).toBeCloseTo(Math.PI / 2)
    expect(acdbReadDimStyleOverrides(dim)).toEqual([{ code: 144, value: 100 }])
  })
})
