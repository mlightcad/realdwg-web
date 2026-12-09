import { AcGeMatrix3d, AcGePoint2d, AcGePoint3d } from '@mlightcad/geometry-engine'

import { AcDbDxfFiler } from '../src/base/AcDbDxfFiler'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbBlockReference } from '../src/entity/AcDbBlockReference'
import {
  acdbBuildSpatialClipUserData,
  acdbGetBlockReferenceSpatialFilter,
  acdbRemoveBlockReferenceSpatialFilter,
  acdbSetBlockReferenceSpatialFilter,
  acdbSetBlockReferenceSpatialFilterEnabled
} from '../src/misc/AcDbSpatialFilterUtil'
import { AcDbDictionary } from '../src/object/AcDbDictionary'
import {
  ACAD_FILTER_DICT,
  ACAD_SPATIAL_FILTER_KEY,
  AcDbSpatialFilter,
  matrixFrom4x3RowMajor
} from '../src/object/AcDbSpatialFilter'

describe('AcDbSpatialFilter', () => {
  it('expands a 2-point rectangle to four corners', () => {
    const filter = new AcDbSpatialFilter()
    filter.boundaryVertices = [
      new AcGePoint2d(0, 0),
      new AcGePoint2d(10, 5)
    ]
    const poly = filter.getClipBoundaryPolygon()
    expect(poly).toHaveLength(4)
    expect(poly[0]).toEqual(new AcGePoint2d(0, 0))
    expect(poly[1]).toEqual(new AcGePoint2d(10, 0))
    expect(poly[2]).toEqual(new AcGePoint2d(10, 5))
    expect(poly[3]).toEqual(new AcGePoint2d(0, 5))
  })

  it('round-trips DXF fields including both 4x3 matrices', () => {
    const filter = new AcDbSpatialFilter()
    filter.objectId = 'A1'
    filter.boundaryVertices = [
      new AcGePoint2d(1, 2),
      new AcGePoint2d(3, 4)
    ]
    filter.clipBoundaryNormal = new AcGePoint3d(0, 0, 1)
    filter.clipBoundaryOrigin = new AcGePoint3d(5, 6, 7)
    filter.clipBoundaryDisplayEnabled = true
    filter.frontClippingEnabled = true
    filter.frontClippingDistance = 1.5
    filter.backClippingEnabled = true
    filter.backClippingDistance = 2.5
    filter.originalInverseBlockXform = matrixFrom4x3RowMajor([
      1, 0, 0, -10, 0, 1, 0, -20, 0, 0, 1, 0
    ])
    filter.clipSpaceTransform = matrixFrom4x3RowMajor([
      2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0
    ])

    const out = new AcDbDxfFiler()
    filter.dxfOutFields(out)

    const restored = new AcDbSpatialFilter()
    restored.dxfInFields(AcDbDxfFiler.fromString(out.toString()))
    expect(restored.boundaryVertices).toHaveLength(2)
    expect(restored.boundaryVertices[0].x).toBeCloseTo(1)
    expect(restored.boundaryVertices[1].y).toBeCloseTo(4)
    expect(restored.clipBoundaryDisplayEnabled).toBe(true)
    expect(restored.frontClippingEnabled).toBe(true)
    expect(restored.frontClippingDistance).toBeCloseTo(1.5)
    expect(restored.backClippingDistance).toBeCloseTo(2.5)
    expect(restored.originalInverseBlockXform.elements[12]).toBeCloseTo(-10)
    expect(restored.clipSpaceTransform.elements[0]).toBeCloseTo(2)
  })

  it('resolves from INSERT extension dictionary ACAD_FILTER → SPATIAL', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()

    const filter = new AcDbSpatialFilter()
    filter.objectId = 'SF1'
    filter.boundaryVertices = [
      new AcGePoint2d(0, 0),
      new AcGePoint2d(100, 50)
    ]
    filter.clipBoundaryDisplayEnabled = true
    db.objects.spatialFilter.setAt(filter.objectId, filter)

    // SPATIAL dictionary owns the filter object.
    const spatialDict = new AcDbDictionary(db)
    spatialDict.objectId = 'SD1'
    spatialDict.setAt(ACAD_SPATIAL_FILTER_KEY, filter)
    db.commitObjectHandle(spatialDict)

    // INSERT.xdict → ACAD_FILTER → SPATIAL dict → filter
    const ext = new AcDbDictionary(db)
    ext.objectId = 'XD1'
    ext.setAt(ACAD_FILTER_DICT, spatialDict)
    db.commitObjectHandle(ext)

    const insert = new AcDbBlockReference('*Model_Space')
    insert.objectId = 'I1'
    insert.database = db
    insert.extensionDictionary = ext.objectId
    insert.position = new AcGePoint3d(0, 0, 0)
    db.commitObjectHandle(insert)

    const resolved = acdbGetBlockReferenceSpatialFilter(insert)
    expect(resolved).toBe(filter)

    const clip = acdbBuildSpatialClipUserData(insert)
    expect(clip?.points).toHaveLength(4)
    expect(clip?.points[0]).toMatchObject({ x: 0, y: 0 })
    expect(clip?.points[2]).toMatchObject({ x: 100, y: 50 })
  })

  it('attaches, disables, and removes a spatial filter via helpers', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()

    const insert = new AcDbBlockReference('*Model_Space')
    insert.position = new AcGePoint3d(10, 20, 0)
    db.tables.blockTable.modelSpace.appendEntity(insert)

    const filter = acdbSetBlockReferenceSpatialFilter(insert, {
      vertices: [
        { x: 0, y: 0 },
        { x: 50, y: 25 }
      ],
      enabled: true
    })
    expect(filter).toBeDefined()
    expect(acdbGetBlockReferenceSpatialFilter(insert)).toBe(filter)
    expect(acdbBuildSpatialClipUserData(insert)?.points).toHaveLength(4)

    // Owner must be the ACAD_FILTER → SPATIAL nested dict, not the DB index.
    const extDict = db.getObjectById(insert.extensionDictionary!)
    expect(extDict).toBeInstanceOf(AcDbDictionary)
    const filterDict = (extDict as AcDbDictionary).getAt(ACAD_FILTER_DICT)
    expect(filterDict).toBeInstanceOf(AcDbDictionary)
    expect(filter!.ownerId).toBe((filterDict as AcDbDictionary).objectId)

    expect(acdbSetBlockReferenceSpatialFilterEnabled(insert, false)).toBe(true)
    expect(acdbBuildSpatialClipUserData(insert)).toBeUndefined()
    expect(acdbGetBlockReferenceSpatialFilter(insert)?.clipBoundaryDisplayEnabled).toBe(
      false
    )

    expect(acdbSetBlockReferenceSpatialFilterEnabled(insert, true)).toBe(true)
    expect(acdbBuildSpatialClipUserData(insert)?.points).toHaveLength(4)

    expect(acdbRemoveBlockReferenceSpatialFilter(insert)).toBe(true)
    expect(acdbGetBlockReferenceSpatialFilter(insert)).toBeUndefined()
    expect(acdbBuildSpatialClipUserData(insert)).toBeUndefined()
    expect(db.objects.spatialFilter.getAt(filter!.objectId)).toBeUndefined()
  })

  it('maps clip points through originalInverse · blockTransform', () => {
    const filter = new AcDbSpatialFilter()
    filter.boundaryVertices = [
      new AcGePoint2d(0, 0),
      new AcGePoint2d(10, 10)
    ]
    // Identity clip-space; original inverse translates by (-100,-200).
    filter.originalInverseBlockXform = matrixFrom4x3RowMajor([
      1, 0, 0, -100, 0, 1, 0, -200, 0, 0, 1, 0
    ])
    const local = filter.getBoundaryPointsInBlockSpace()
    expect(local[0].x).toBeCloseTo(-100)
    expect(local[0].y).toBeCloseTo(-200)
    // Current block puts geometry back: translate (+100,+200).
    const block = new AcGeMatrix3d().makeTranslation(100, 200, 0)
    const wcs = filter.getBoundaryPointsInWcs(block)
    expect(wcs[0].x).toBeCloseTo(0)
    expect(wcs[0].y).toBeCloseTo(0)
    expect(wcs[2].x).toBeCloseTo(10)
    expect(wcs[2].y).toBeCloseTo(10)
  })
})
