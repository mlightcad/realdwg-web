import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { AcGeMatrix3d } from '@mlightcad/geometry-engine'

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
          x: -0.5,
          y: -0.5,
          z: -0.5
        }
      )
      expect((restoredSolid as AcDb3dSolid).geometricExtents.max).toMatchObject(
        {
          x: 0.5,
          y: 0.5,
          z: 0.5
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

  it('rejects transformed SAB instead of writing stale geometry', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    db.createDefaultData()
    const solid = new AcDb3dSolid({ sabBytes: cube })
    db.tables.blockTable.modelSpace.appendEntity(solid)
    solid.transformBy(new AcGeMatrix3d().makeTranslation(1, 2, 3))
    expect(() => db.dxfOut(undefined, 16, 'AC1032')).toThrow(
      'Cannot write transformed 3DSOLID'
    )
  })
})
