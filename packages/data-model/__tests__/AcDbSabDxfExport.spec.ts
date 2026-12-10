import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { AcGeMatrix3d } from '@mlightcad/geometry-engine'

import { acdbBuildAcisModel } from '../src/acis/AcDbAcisEntities.js'
import { acdbParseAcisSab } from '../src/acis/AcDbAcisSab.js'
import {
  acdbAcisTransformFromBody,
  acdbAcisTransformPoint
} from '../src/acis/AcDbAcisTransform.js'
import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import { AcDbBlockTableRecord, AcDbDatabase } from '../src/database'
import { AcDbNativeDxfConverter } from '../src/dxf'
import { AcDb3dSolid, AcDbRegion } from '../src/entity'

const cube = new Uint8Array(
  readFileSync(join(__dirname, 'fixtures', 'acis-cube.sab'))
)

describe('SAB-only DXF export', () => {
  it.each(['ascii', 'binary'] as const)(
    'round-trips multiple modeler entities as %s',
    async format => {
      const db = new AcDbDatabase()
      acdbHostApplicationServices().workingDatabase = db
      db.createDefaultData()
      const regionBytes = cube.slice()
      regionBytes[33] = 'E'.charCodeAt(0)
      const solid = new AcDb3dSolid({ sabBytes: cube })
      const region = new AcDbRegion({ sabBytes: regionBytes })
      db.tables.blockTable.modelSpace.appendEntity([solid, region])
      const block = new AcDbBlockTableRecord()
      block.name = 'ACIS_BLOCK'
      db.tables.blockTable.add(block)
      block.appendEntity(new AcDb3dSolid({ sabBytes: cube }))

      const output = db.dxfOut(undefined, 16, 'AC1032', { format })
      const bytes =
        typeof output === 'string' ? new TextEncoder().encode(output) : output
      const read = new AcDbDatabase()
      acdbHostApplicationServices().workingDatabase = read
      await new AcDbNativeDxfConverter().read(bytes.buffer, read, {
        minimumChunkSize: 50
      })
      const entities = [...read.tables.blockTable.modelSpace.newIterator()]
      const restoredSolid = entities.find(
        entity => entity instanceof AcDb3dSolid
      )
      const restoredRegion = entities.find(
        entity => entity instanceof AcDbRegion
      )
      expect(restoredSolid).toBeInstanceOf(AcDb3dSolid)
      expect(restoredRegion).toBeInstanceOf(AcDbRegion)
      expect((restoredSolid as AcDb3dSolid).sabBytes).toEqual(cube)
      expect((restoredRegion as AcDbRegion).sabBytes).toEqual(regionBytes)
      expect((restoredSolid as AcDb3dSolid).hasRenderableGeometry).toBe(true)
      expect((restoredSolid as AcDb3dSolid).geometricExtents.min).toMatchObject(
        {
          x: 0,
          y: 0,
          z: 0
        }
      )
      expect((restoredSolid as AcDb3dSolid).geometricExtents.max).toMatchObject(
        {
          x: 1,
          y: 1,
          z: 1
        }
      )
      expect((restoredSolid as AcDb3dSolid).geometricExtents.min).toEqual(
        solid.geometricExtents.min
      )
      expect((restoredSolid as AcDb3dSolid).geometricExtents.max).toEqual(
        solid.geometricExtents.max
      )
      const restoredBlock = read.tables.blockTable.getAt('ACIS_BLOCK')
      expect(restoredBlock).toBeDefined()
      const blockSolid = [...restoredBlock!.newIterator()].find(
        entity => entity instanceof AcDb3dSolid
      ) as AcDb3dSolid
      expect(blockSolid.sabBytes).toEqual(cube)
    }
  )

  it('rejects SAB-only output to pre-2013 DXF', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    db.createDefaultData()
    db.tables.blockTable.modelSpace.appendEntity(
      new AcDb3dSolid({ sabBytes: cube })
    )
    expect(() => db.dxfOut(undefined, 16, 'AC1024')).toThrow()
  })

  it('treats unset filer version as latest for SAB-only export', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    db.createDefaultData()
    const solid = new AcDb3dSolid({ sabBytes: cube })
    db.tables.blockTable.modelSpace.appendEntity(solid)
    const filer = new AcDbDxfFiler({ database: db })
    filer.acisDataRecords = []
    expect(() => solid.dxfOutFields(filer)).not.toThrow()
    expect(filer.acisDataRecords).toHaveLength(1)
    expect(filer.acisDataRecords![0].bytes).toEqual(cube)
  })

  it.each([
    new Uint8Array(),
    new Uint8Array([1, 2, 3]),
    cube.slice(0, -20),
    new Uint8Array([0, ...cube])
  ])('rejects malformed or prefixed SAB payloads', bytes => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    db.createDefaultData()
    db.tables.blockTable.modelSpace.appendEntity(
      new AcDb3dSolid({ sabBytes: bytes })
    )
    expect(() => db.dxfOut(undefined, 16, 'AC1032')).toThrow(
      'Cannot write invalid SAB data'
    )
  })

  it('writes translated SAB-only solids with the composed body transform', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    db.createDefaultData()
    const solid = new AcDb3dSolid({ sabBytes: cube })
    db.tables.blockTable.modelSpace.appendEntity(solid)
    solid.transformBy(new AcGeMatrix3d().makeTranslation(1, 2, 3))
    const filer = new AcDbDxfFiler({ database: db })
    filer.acisDataRecords = []

    expect(() => solid.dxfOutFields(filer)).not.toThrow()
    expect(filer.acisDataRecords).toHaveLength(1)
    const transformedBytes = filer.acisDataRecords![0]!.bytes
    expect(transformedBytes).not.toEqual(cube)
    expect(solid.sabBytes).toEqual(cube)

    const model = acdbBuildAcisModel(acdbParseAcisSab(transformedBytes))
    const transform = acdbAcisTransformFromBody(model.bodies[0]!)
    expect(acdbAcisTransformPoint([0, 0, 0], transform)).toEqual([
      1.5, 2.5, 3.5
    ])
  })

  it.each(['ascii', 'binary'] as const)(
    'round-trips a transformed SAB-only solid as %s DXF',
    async format => {
      const db = new AcDbDatabase()
      acdbHostApplicationServices().workingDatabase = db
      db.createDefaultData()
      const solid = new AcDb3dSolid({ sabBytes: cube })
      solid.transformBy(new AcGeMatrix3d().makeTranslation(1, 2, 3))
      solid.transformBy(new AcGeMatrix3d().makeRotationZ(Math.PI / 2))
      db.tables.blockTable.modelSpace.appendEntity(solid)

      const output = db.dxfOut(undefined, 16, 'AC1032', { format })
      const bytes =
        typeof output === 'string' ? new TextEncoder().encode(output) : output
      const read = new AcDbDatabase()
      acdbHostApplicationServices().workingDatabase = read
      await new AcDbNativeDxfConverter().read(bytes.buffer, read, {
        minimumChunkSize: 50
      })

      const restored = [
        ...read.tables.blockTable.modelSpace.newIterator()
      ].find(entity => entity instanceof AcDb3dSolid)
      expect(restored).toBeInstanceOf(AcDb3dSolid)
      if (!(restored instanceof AcDb3dSolid)) {
        throw new Error('DXF round-trip did not restore a 3DSOLID')
      }
      const restoredSabBytes = restored.sabBytes
      if (!restoredSabBytes) {
        throw new Error('DXF round-trip did not restore a SAB payload')
      }
      expect(restoredSabBytes).not.toEqual(cube)
      const model = acdbBuildAcisModel(acdbParseAcisSab(restoredSabBytes))
      const transform = acdbAcisTransformFromBody(model.bodies[0]!)
      const point = acdbAcisTransformPoint([0, 0, 0], transform)
      expect(point[0]).toBeCloseTo(-2.5)
      expect(point[1]).toBeCloseTo(1.5)
      expect(point[2]).toBeCloseTo(3.5)
      expect(restored.geometricExtents.min).toMatchObject({
        x: -3,
        y: 1,
        z: 3
      })
      expect(restored.geometricExtents.max).toMatchObject({
        x: -2,
        y: 2,
        z: 4
      })
    }
  )
})
