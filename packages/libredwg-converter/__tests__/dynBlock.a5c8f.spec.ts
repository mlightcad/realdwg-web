import {
  AcDbBlockReference,
  AcDbDatabase,
  AcDbDxfCode,
  AcDbDynBlockReference,
  acdbHostApplicationServices,
  AcDbResultBuffer
} from '@mlightcad/data-model'
import { DwgDatabase } from '@mlightcad/libredwg-web'

import { AcDbEntityConverter } from '../src/AcDbEntitiyConverter'
import { AcDbLibreDwgConverter } from '../src/AcDbLibreDwgConverter'

class TestLibreDwgConverter extends AcDbLibreDwgConverter {
  processBlockTablesPublic(model: unknown, db: AcDbDatabase) {
    return this.processBlockTables(model as DwgDatabase, db)
  }

  processDynBlockMetadataPublic(model: unknown, db: AcDbDatabase) {
    ;(
      this as unknown as {
        processDynBlockMetadata: (m: DwgDatabase, d: AcDbDatabase) => void
      }
    ).processDynBlockMetadata(model as DwgDatabase, db)
  }
}

function createModel(blockHandle = 'A4232') {
  return {
    tables: {
      BLOCK_RECORD: {
        entries: [
          {
            name: '*U60',
            handle: 'A4240',
            ownerHandle: '1',
            flags: 0,
            basePoint: { x: 0, y: 0, z: 0 },
            entities: [],
            ownerDictionaryHardId: 'A4241'
          },
          {
            name: 'Light_Building_Mounted',
            handle: 'A4232',
            ownerHandle: '1',
            flags: 0,
            basePoint: { x: 0, y: 0, z: 0 },
            entities: [],
            ownerDictionaryHardId: 'A4233'
          }
        ]
      }
    },
    objects: {
      DICTIONARY: [
        {
          handle: 'A5C90',
          ownerHandle: 'A5C8F',
          entries: {
            AcDbBlockRepresentation: 'A5C92'
          }
        },
        {
          handle: 'A5C92',
          ownerHandle: 'A5C90',
          entries: {
            AcDbRepData: 'A5C93'
          }
        },
        {
          handle: 'A4233',
          ownerHandle: 'A4232',
          entries: {
            ACAD_ENHANCEDBLOCK: 'A4234'
          }
        }
      ],
      BLOCKREPRESENTATION: [
        {
          handle: 'A5C93',
          ownerHandle: 'A5C92',
          flag: 1,
          blockHandle
        }
      ]
    }
  }
}

function createInsert(ownerBlockRecordSoftId: string) {
  const entityConverter = new AcDbEntityConverter()
  const insert = entityConverter.convert({
    type: 'INSERT',
    handle: 'A5C8F',
    ownerBlockRecordSoftId,
    name: '*U60',
    insertionPoint: { x: 0, y: 0, z: 0 },
    xScale: 1,
    yScale: 1,
    zScale: 1,
    rotation: 0,
    extrusionDirection: { x: 0, y: 0, z: 1 },
    ownerDictionaryHardId: 'A5C90',
    layer: '0',
    attribs: []
  } as never)
  return insert as AcDbBlockReference
}

describe('libredwg dyn-block metadata import', () => {
  it('wires INSERT xdict + dictionaries so A5C8F-like insert is dynamic and draws *U60', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db

    const model = createModel()

    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processBlockTablesPublic(model, db)
    converter.processDynBlockMetadataPublic(model, db)

    const blockRef = createInsert(db.tables.blockTable.modelSpace.objectId)
    expect(blockRef).toBeInstanceOf(AcDbBlockReference)
    db.tables.blockTable.modelSpace.appendEntity(blockRef)

    expect(blockRef.blockName).toBe('*U60')
    expect(blockRef.extensionDictionary?.toUpperCase()).toBe('A5C90')

    const dyn = new AcDbDynBlockReference(blockRef)
    expect(dyn.isDynamicBlock()).toBe(true)
    expect(blockRef.drawableBlockTableRecord?.name).toBe('*U60')
    expect(dyn.anonymousBlockTableRecord()?.toUpperCase()).toBe('A4240')
    expect(dyn.dynamicBlockTableRecord()).toBe('A4232')

    // A reference that leads to no block must not be returned.
    for (const blockHandle of ['0', 'FFFFF', 'A5C8F']) {
      const brokenDb = new AcDbDatabase()
      brokenDb.createDefaultData()
      acdbHostApplicationServices().workingDatabase = brokenDb
      const brokenModel = createModel(blockHandle)
      const brokenConverter = new TestLibreDwgConverter({ useWorker: false })
      brokenConverter.processBlockTablesPublic(brokenModel, brokenDb)
      const ref = new AcDbBlockReference('*U60')
      ref.objectId = 'A5C8F'
      ref.extensionDictionary = 'A5C90'
      brokenDb.tables.blockTable.modelSpace.appendEntity(ref)
      expect(brokenDb.getObjectById('A5C8F')).toBe(ref)
      brokenConverter.processDynBlockMetadataPublic(brokenModel, brokenDb)
      const broken = new AcDbDynBlockReference(ref)
      expect(broken.isDynamicBlock()).toBe(true)
      expect(broken.dynamicBlockTableRecord()).toBeUndefined()
    }

    // A broken reference must not mask a valid AcDbBlockRepBTag on the *U BTR.
    const btagDb = new AcDbDatabase()
    btagDb.createDefaultData()
    acdbHostApplicationServices().workingDatabase = btagDb
    const btagModel = createModel('FFFFF')
    const btagConverter = new TestLibreDwgConverter({ useWorker: false })
    btagConverter.processBlockTablesPublic(btagModel, btagDb)
    const anonBtr = btagDb.tables.blockTable.getAt('*U60')!
    anonBtr.setXData(
      new AcDbResultBuffer([
        {
          code: AcDbDxfCode.ExtendedDataRegAppName,
          value: 'AcDbBlockRepBTag'
        },
        { code: AcDbDxfCode.ExtendedDataHandle, value: 'A4232' }
      ])
    )
    const btagRef = new AcDbBlockReference('*U60')
    btagRef.objectId = 'A5C8F'
    btagRef.extensionDictionary = 'A5C90'
    btagDb.tables.blockTable.modelSpace.appendEntity(btagRef)
    btagConverter.processDynBlockMetadataPublic(btagModel, btagDb)
    const btagDyn = new AcDbDynBlockReference(btagRef)
    expect(btagDyn.isDynamicBlock()).toBe(true)
    expect(btagDyn.anonymousBlockTableRecord()?.toUpperCase()).toBe('A4240')
    expect(btagDyn.dynamicBlockTableRecord()).toBe('A4232')
  })

  it('imports representation data even without decoded dictionaries', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db

    const model = createModel()
    model.objects.DICTIONARY = []
    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processBlockTablesPublic(model, db)
    converter.processDynBlockMetadataPublic(model, db)

    const rep = db.getObjectById('A5C93') as unknown as
      | { blockId?: string }
      | undefined
    expect(rep?.blockId).toBe('A4232')
  })
})
