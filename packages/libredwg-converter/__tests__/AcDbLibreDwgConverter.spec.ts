import {
  AcCmColor,
  AcCmColorMethod,
  AcDbAnnotScaleObjectContextData,
  AcDbBlkRefObjectContextData,
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbDictionary,
  AcDbDictionaryVar,
  AcDbDimensionObjectContextData,
  AcDbLine,
  AcDbMTextObjectContextData,
  AcDbScale,
  AcDbSysVarManager,
  AcDbSystemVariables,
  AcDbTextObjectContextData,
  ACTIVE_VPORT_NAME
} from '@mlightcad/data-model'
import type { DwgDatabase } from '@mlightcad/libredwg-web'

import { AcDbLibreDwgConverter } from '../src/AcDbLibreDwgConverter'

class TestLibreDwgConverter extends AcDbLibreDwgConverter {
  processHeaderPublic(model: any, db: AcDbDatabase) {
    return this.processHeader(model, db)
  }

  processLayersPublic(model: any, db: AcDbDatabase) {
    return this.processLayers(model, db)
  }

  processDimStylesPublic(model: any, db: AcDbDatabase) {
    return this.processDimStyles(model, db)
  }

  processObjectsPublic(model: any, db: AcDbDatabase) {
    return this.processObjects(model, db)
  }

  processViewportsPublic(model: any, db: AcDbDatabase) {
    return this.processViewports(model, db)
  }

  processBlockTablesPublic(model: any, db: AcDbDatabase) {
    return this.processBlockTables(model, db)
  }

  processBlocksPublic(model: unknown, db: AcDbDatabase) {
    return this.processBlocks(model as DwgDatabase, db)
  }
}

describe('AcDbLibreDwgConverter', () => {
  it('sets thumbnailImage from model thumbnailImage bytes', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

    converter.processHeaderPublic(
      {
        header: {},
        thumbnailImage: bytes
      },
      db
    )

    expect(db.thumbnailImage).toEqual(bytes)
  })

  it('sets the database version from ACADVER', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    for (const acadver of ['AC1012', 'AC1015', 'AC1027', 'AC1032']) {
      const db = new AcDbDatabase()
      converter.processHeaderPublic({ header: { ACADVER: acadver } }, db)
      expect(db.version.name).toBe(acadver)
    }
  })

  it('keeps the default version when ACADVER is missing or unknown', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const initial = new AcDbDatabase().version.name

    // LibreDWG names some releases AcDbDwgVersion does not list.
    for (const acadver of [undefined, '', 'AC1.3', 'AC103-4', 'AC1050', 27]) {
      const db = new AcDbDatabase()
      converter.processHeaderPublic(
        { header: { ACADVER: acadver, LWDISPLAY: 1 } },
        db
      )
      expect(db.version.name).toBe(initial)
      // The rest of the header is still read.
      expect(db.lwdisplay).toBe(true)
    }
  })

  it('keeps the default version for drawings before R13', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const initial = new AcDbDatabase().version.name

    for (const acadver of ['AC2.10', 'AC1006', 'AC1009', 'AC1011']) {
      const db = new AcDbDatabase()
      db.createDefaultData()
      converter.processHeaderPublic({ header: { ACADVER: acadver } }, db)
      expect(db.version.name).toBe(initial)
      expect(db.dxfOut()).toContain('\nOBJECTS\n')
    }
  })

  it('resets a reused database for pre-R13 or unknown DWG versions', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    for (const acadver of ['AC1009', 'AC1.3', undefined]) {
      const db = new AcDbDatabase()
      converter.processHeaderPublic({ header: { ACADVER: 'AC1032' } }, db)
      expect(db.version.name).toBe('AC1032')

      converter.processHeaderPublic({ header: { ACADVER: acadver } }, db)
      expect(db.version.name).toBe('AC1014')
    }
  })

  it('exports true colours of a DWG when dxfOut gets no version', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const db = new AcDbDatabase()
    db.createDefaultData()
    converter.processHeaderPublic({ header: { ACADVER: 'AC1027' } }, db)

    const line = new AcDbLine({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })
    line.color = new AcCmColor(AcCmColorMethod.ByColor, 0x123456)
    db.tables.blockTable.modelSpace.appendEntity(line)

    const dxf = db.dxfOut() as string
    expect(dxf).toMatch(/\$ACADVER\n1\nAC1027\n/)
    expect(dxf).toContain(`\n420\n${0x123456}\n`)
  })

  it('maps TILEMODE from the DWG header', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const paper = new AcDbDatabase()
    converter.processHeaderPublic({ header: { TILEMODE: 0 } }, paper)
    expect(paper.tilemode).toBe(0)

    const model = new AcDbDatabase()
    converter.processHeaderPublic({ header: { TILEMODE: 1 } }, model)
    expect(model.tilemode).toBe(1)

    const missing = new AcDbDatabase()
    converter.processHeaderPublic({ header: {} }, missing)
    expect(missing.tilemode).toBe(1)
  })

  describe('XCLIPFRAME of the DWG header', () => {
    const read = (acadver: string, value?: unknown) => {
      const converter = new TestLibreDwgConverter({ useWorker: false })
      const db = new AcDbDatabase()
      db.createDefaultData()
      converter.processHeaderPublic(
        { header: { ACADVER: acadver, XCLIPFRAME: value } },
        db
      )
      return db
    }
    const kept = (acadver: string, value?: unknown) =>
      read(acadver, value).dxfHeaderExtras.find(v => v.name === '$XCLIPFRAME')
        ?.pairs

    it('is group 280 since R2010', () => {
      for (const acadver of ['AC1024', 'AC1027', 'AC1032']) {
        for (const value of [0, 1, 2]) {
          expect(kept(acadver, value)).toEqual([{ code: 280, value }])
        }
      }
    })

    it('is the flag 290 in R2004 and R2007, which cannot hold 2', () => {
      for (const acadver of ['AC1018', 'AC1021']) {
        expect(kept(acadver, 0)).toEqual([{ code: 290, value: false }])
        expect(kept(acadver, 1)).toEqual([{ code: 290, value: true }])
        expect(kept(acadver, 2)).toBeUndefined()
      }
    })

    it('is ignored before R2004, where LibreDWG always returns 0', () => {
      for (const acadver of ['AC1009', 'AC1014', 'AC1015']) {
        expect(kept(acadver, 0)).toBeUndefined()
      }
    })

    it('is ignored when it is missing or not a valid value', () => {
      for (const value of [undefined, null, 3, 255, '0']) {
        expect(kept('AC1032', value)).toBeUndefined()
      }
    })

    it('is written to DXF', () => {
      expect(read('AC1021', 0).dxfOut()).toContain('\n$XCLIPFRAME\n290\n0\n')
      expect(read('AC1021', 1).dxfOut()).toContain('\n$XCLIPFRAME\n290\n1\n')
      expect(read('AC1032', 0).dxfOut()).toContain('\n$XCLIPFRAME\n280\n0\n')
      expect(read('AC1021', 2).dxfOut()).not.toContain('$XCLIPFRAME')
    })
  })

  describe('AcDbVariableDictionary', () => {
    const read = (
      values: Record<string, string>,
      { name = 'AcDbVariableDictionary', returned = true } = {}
    ) => {
      const db = new AcDbDatabase()
      db.createDefaultData()
      const names = Object.keys(values)
      const handle = (index: number) => `A${index}`
      new TestLibreDwgConverter({ useWorker: false }).processObjectsPublic(
        {
          objects: {
            DICTIONARY: [
              {
                handle: 'C',
                ownerHandle: '0',
                entries: { ACAD_OTHER: '9E', [name]: '9F' }
              },
              { handle: '9E', ownerHandle: 'C', entries: { X: '9F' } },
              {
                handle: '9F',
                ownerHandle: 'C',
                entries: Object.fromEntries(names.map((n, i) => [n, handle(i)]))
              }
            ],
            DICTIONARYVAR: returned
              ? names.map((n, i) => ({
                  handle: handle(i),
                  ownerHandle: '9F',
                  schema: 0,
                  value: values[n]
                }))
              : undefined,
            GROUP: [],
            XRECORD: [],
            LAYOUT: [],
            IMAGEDEF: [],
            LAYER_FILTER: [],
            LAYER_INDEX: [],
            MLEADERSTYLE: [],
            SPATIAL_FILTER: []
          },
          tables: { BLOCK_RECORD: { entries: [] } }
        },
        db
      )
      return db
    }
    const attached = (db: AcDbDatabase) =>
      db.objects.dictionary.getAt('AcDbVariableDictionary')
    const value = (db: AcDbDatabase, name: string) => {
      const variable = (attached(db) as AcDbDictionary | undefined)?.getAt(name)
      return variable instanceof AcDbDictionaryVar ? variable.value : undefined
    }

    it('is found and written to DXF without CANNOSCALE', () => {
      const db = read({ DIMASSOC: '1', XCLIPFRAME: '0' })
      expect(value(db, 'XCLIPFRAME')).toBe('0')
      expect(value(db, 'DIMASSOC')).toBe('1')
      const dxf = String(db.dxfOut())
      expect(dxf).toContain('\nAcDbVariableDictionary\n')
      expect(dxf).toContain('\nXCLIPFRAME\n')
      expect(dxf.split('\nDICTIONARYVAR\n')).toHaveLength(3)
    })

    it('is found by the name in capitals of R13 and R14', () => {
      const db = read(
        { XCLIPFRAME: '0', CANNOSCALE: '1:50' },
        { name: 'ACDBVARIABLEDICTIONARY' }
      )
      expect(value(db, 'XCLIPFRAME')).toBe('0')
      expect(db.cannoscale).toBe('1:50')
    })

    it('gives CANNOSCALE and ANNOALLVISIBLE', () => {
      const db = read({ CANNOSCALE: '1:50', ANNOALLVISIBLE: '0' })
      expect(db.cannoscale).toBe('1:50')
      expect(db.annoallvisible).toBe(false)

      const without = read({ XCLIPFRAME: '1' })
      expect(without.cannoscale).toBe('1:1')
      expect(without.annoallvisible).toBe(true)
    })

    it('is left out when the parser does not return the variables', () => {
      expect(attached(read({ XCLIPFRAME: '0' }, { returned: false }))).toBe(
        undefined
      )
    })
  })

  it('maps LWDISPLAY from the DWG header', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const on = new AcDbDatabase()
    converter.processHeaderPublic({ header: { LWDISPLAY: 1 } }, on)
    expect(on.lwdisplay).toBe(true)

    const off = new AcDbDatabase()
    off.lwdisplay = true
    converter.processHeaderPublic({ header: { LWDISPLAY: 0 } }, off)
    expect(off.lwdisplay).toBe(false)

    const missing = new AcDbDatabase()
    converter.processHeaderPublic({ header: {} }, missing)
    expect(missing.lwdisplay).toBe(false)
  })

  it('maps PSLTSCALE, ORTHOMODE, CLAYER, CMLSCALE, and CELWEIGHT from the DWG header', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const mapped = new AcDbDatabase()
    converter.processHeaderPublic(
      {
        header: {
          PSLTSCALE: 0,
          ORTHOMODE: 1,
          CLAYER: 'Lines',
          CMLSCALE: 20,
          CMLSTYLE: 'Standard',
          CELWEIGHT: 25 // 0.25 mm, already decoded by LibreDWG
        }
      },
      mapped
    )
    expect(mapped.psltscale).toBe(false)
    expect(mapped.orthomode).toBe(1)
    expect(mapped.clayer).toBe('Lines')
    expect(mapped.cmlscale).toBe(20)
    expect(mapped.cmlstyle).toBe('Standard')
    expect(mapped.celweight).toBe(25)

    const handleOnly = new AcDbDatabase()
    handleOnly.cmlstyle = 'KeepMe'
    converter.processHeaderPublic({ header: { CMLSTYLE: 8536424 } }, handleOnly)
    // Raw DWG handles are not style names — leave the constructor/default alone.
    expect(handleOnly.cmlstyle).toBe('KeepMe')
  })

  it('maps NORTHDIRECTION from the DWG header', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const withNorth = new AcDbDatabase()
    converter.processHeaderPublic(
      { header: { NORTHDIRECTION: Math.PI / 6 } },
      withNorth
    )
    expect(withNorth.northdirection).toBe(Math.PI / 6)

    const missing = new AcDbDatabase()
    converter.processHeaderPublic({ header: {} }, missing)
    expect(missing.northdirection).toBe(0)
  })

  it('maps DWGCODEPAGE from the DWG header', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const withCodePage = new AcDbDatabase()
    converter.processHeaderPublic(
      { header: { DWGCODEPAGE: 'ANSI_936' } },
      withCodePage
    )
    expect(withCodePage.dwgCodePage).toBe('ANSI_936')

    const blank = new AcDbDatabase()
    converter.processHeaderPublic({ header: { DWGCODEPAGE: '  ' } }, blank)
    expect(blank.dwgCodePage).toBeUndefined()

    const missing = new AcDbDatabase()
    converter.processHeaderPublic({ header: {} }, missing)
    expect(missing.dwgCodePage).toBeUndefined()
  })

  it('resolves DIMTXSTY handles and records annotative scale', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processDimStylesPublic(
      {
        tables: {
          STYLE: {
            entries: [{ name: '仿宋', handle: '28D' }]
          },
          DIMSTYLE: {
            entries: [
              {
                name: '1-1',
                handle: 'C38',
                ownerHandle: '0',
                DIMTXT: 3,
                DIMSCALE: 1,
                DIMTXSTY: 0x28d
              }
            ]
          }
        },
        dimStyleAnnotationScales: { '1-1': 16 }
      },
      db
    )
    expect(db.tables.dimStyleTable.getAt('1-1')?.dimtxsty).toBe('仿宋')
    expect(db.getDimStyleAnnotationScale('1-1')).toBe(16)
  })

  it('resolves DIMLDRBLK handles and DIMBLK names to arrow blocks', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processDimStylesPublic(
      {
        tables: {
          BLOCK_RECORD: {
            entries: [
              { name: '_DOT', handle: '2A' },
              { name: 'ACE', handle: '11' },
              { name: '_OPEN90', handle: 'ACE' },
              { name: '_OPEN', handle: '2B' }
            ]
          },
          DIMSTYLE: {
            entries: [
              {
                name: 'Arrows',
                handle: 'C38',
                ownerHandle: '0',
                DIMLDRBLK: 0x2a,
                DIMBLK: '_CLOSEDFILLED',
                DIMBLK1: 'ACE',
                DIMBLK2: '43'
              },
              {
                name: 'DefaultArrow',
                handle: 'C39',
                ownerHandle: '0',
                DIMLDRBLK: 0,
                DIMBLK: '.',
                DIMBLK1: '',
                DIMBLK2: 'NOT_A_HANDLE'
              }
            ]
          }
        }
      },
      db
    )

    const arrows = db.tables.dimStyleTable.getAt('Arrows')
    expect(arrows?.dimldrblk).toBe('_DOT')
    expect(arrows?.dimblk).toBe('_CLOSEDFILLED')
    // "ACE" is the block name, even though another record's handle is ACE.
    expect(arrows?.dimblk1).toBe('ACE')
    expect(arrows?.dimblk2).toBe('_OPEN')

    const defaults = db.tables.dimStyleTable.getAt('DefaultArrow')
    expect(defaults?.dimldrblk).toBe('')
    expect(defaults?.dimblk).toBe('')
    expect(defaults?.dimblk1).toBe('')
    expect(defaults?.dimblk2).toBe('NOT_A_HANDLE')
  })

  it('maps the lineweights and linetypes of dimension styles', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const base = { ownerHandle: '0' }
    converter.processDimStylesPublic(
      {
        tables: {
          DIMSTYLE: {
            entries: [
              {
                ...base,
                name: 'Lines',
                handle: 'C38',
                DIMLWD: -1,
                DIMLWE: 13,
                DIMLTYPE: 'CENTER',
                DIMLTEX1: 'ByLayer',
                DIMLTEX2: 'HIDDEN'
              },
              // Drawings older than R2000 have none of these fields.
              { ...base, name: 'Missing', handle: 'C39' }
            ]
          }
        }
      },
      db
    )

    const lines = db.tables.dimStyleTable.getAt('Lines')
    expect(lines?.dimlwd).toBe(-1)
    expect(lines?.dimlwe).toBe(13)
    expect(lines?.dimltype).toBe('CENTER')
    expect(lines?.dimltex1).toBe('ByLayer')
    expect(lines?.dimltex2).toBe('HIDDEN')

    const missing = db.tables.dimStyleTable.getAt('Missing')
    expect(missing?.dimlwd).toBe(-2)
    expect(missing?.dimlwe).toBe(-2)
    expect(missing?.dimltype).toBe('')
  })

  it('registers symbol BTRs before appending paper-space INSERTs', async () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    let insertSawSymbolBlock = false
    db.events.entityAppended.addEventListener(args => {
      const entities = Array.isArray(args.entity) ? args.entity : [args.entity]
      for (const entity of entities) {
        if (
          entity.type === 'INSERT' ||
          (entity as { blockName?: string }).blockName === 'TitleBlock'
        ) {
          insertSawSymbolBlock = !!db.tables.blockTable.getAt('TitleBlock')
        }
      }
    })

    // *Paper_Space listed before the referenced symbol — the bug that emptied
    // title-block INSERTs when entities were filled in the same BTR loop.
    const model = {
      tables: {
        BLOCK_RECORD: {
          entries: [
            {
              name: '*Model_Space',
              handle: '1F',
              ownerHandle: '1',
              flags: 0,
              basePoint: { x: 0, y: 0, z: 0 },
              entities: []
            },
            {
              name: '*Paper_Space',
              handle: '1B',
              ownerHandle: '1',
              flags: 0,
              basePoint: { x: 0, y: 0, z: 0 },
              entities: [
                {
                  type: 'INSERT',
                  handle: '2607',
                  ownerBlockRecordSoftId: '1B',
                  name: 'TitleBlock',
                  insertionPoint: { x: 0, y: 0, z: 0 },
                  xScale: 1,
                  yScale: 1,
                  zScale: 1,
                  rotation: 0,
                  extrusionDirection: { x: 0, y: 0, z: 1 },
                  layer: '0',
                  attribs: []
                }
              ]
            },
            {
              name: 'TitleBlock',
              handle: 'B8',
              ownerHandle: '1',
              flags: 0,
              basePoint: { x: 0, y: 0, z: 0 },
              entities: [
                {
                  type: 'LINE',
                  handle: 'B9',
                  ownerBlockRecordSoftId: 'B8',
                  startPoint: { x: 0, y: 0, z: 0 },
                  endPoint: { x: 10, y: 0, z: 0 },
                  extrusionDirection: { x: 0, y: 0, z: 1 },
                  layer: '0'
                }
              ]
            }
          ]
        }
      }
    }
    converter.processBlockTablesPublic(model, db)
    await converter.processBlocksPublic(model, db)

    expect(db.tables.blockTable.getAt('TitleBlock')).toBeDefined()
    const paper = db.tables.blockTable.getAt('*Paper_Space')
    expect(paper).toBeDefined()
    const inserts = [...paper!.newIterator()].filter(
      e => (e as { blockName?: string }).blockName === 'TitleBlock'
    )
    expect(inserts.length).toBe(1)
    expect(insertSawSymbolBlock).toBe(true)
    expect(
      [...db.tables.blockTable.getAt('TitleBlock')!.newIterator()].length
    ).toBe(1)
  })

  it('imports the path and the unloaded state of xrefs', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const record = {
      ownerHandle: '1',
      basePoint: { x: 0, y: 0, z: 0 },
      entities: []
    }
    converter.processBlockTablesPublic(
      {
        tables: {
          BLOCK_RECORD: {
            entries: [
              {
                ...record,
                name: 'A',
                handle: 'A1',
                flags: 68,
                xrefPath: '..\\a.dwg'
              },
              {
                ...record,
                name: 'B',
                handle: 'B1',
                flags: 76,
                xrefPath: 'b.dwg',
                isUnloaded: true
              },
              { ...record, name: 'C', handle: 'C1', flags: 64 }
            ]
          }
        }
      },
      db
    )
    const read = ['A', 'B', 'C'].map(name => {
      const btr = db.tables.blockTable.getAt(name)!
      return [btr.isXref, btr.pathName, btr.isUnloaded]
    })
    expect(read).toEqual([
      [true, '..\\a.dwg', false],
      [true, 'b.dwg', true],
      [false, '', false]
    ])
  })

  it('appends paper-space entities after their extension dictionaries load', async () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const hasFieldsAtAppend: boolean[] = []
    db.events.entityAppended.addEventListener(args => {
      const entities = Array.isArray(args.entity) ? args.entity : [args.entity]
      for (const entity of entities) {
        if (entity.objectId === 'T1') hasFieldsAtAppend.push(entity.hasFields)
      }
    })

    const model = {
      tables: {
        BLOCK_RECORD: {
          entries: [
            {
              name: '*Paper_Space',
              handle: '1B',
              ownerHandle: '1',
              flags: 0,
              basePoint: { x: 0, y: 0, z: 0 },
              entities: [
                {
                  type: 'TEXT',
                  handle: 'T1',
                  ownerBlockRecordSoftId: '1B',
                  ownerDictionaryHardId: 'X1',
                  text: 'makeall.dwg',
                  startPoint: { x: 0, y: 0, z: 0 },
                  textHeight: 1,
                  rotation: 0,
                  extrusionDirection: { x: 0, y: 0, z: 1 },
                  layer: '0'
                }
              ]
            }
          ]
        }
      },
      objects: {
        DICTIONARY: [
          { handle: 'X1', ownerHandle: 'T1', entries: { ACAD_FIELD: 'F1' } },
          { handle: 'F1', ownerHandle: 'X1', entries: {} }
        ],
        XRECORD: [],
        LAYOUT: [],
        IMAGEDEF: [],
        LAYER_FILTER: [],
        LAYER_INDEX: [],
        MLEADERSTYLE: [],
        SPATIAL_FILTER: []
      }
    }
    converter.processBlockTablesPublic(model, db)
    converter.processObjectsPublic(model, db)
    await converter.processBlocksPublic(model, db)

    expect(hasFieldsAtAppend).toEqual([true])
  })

  it('uses the closed-filled arrow when the block table is missing', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processDimStylesPublic(
      {
        tables: {
          DIMSTYLE: {
            entries: [
              {
                name: 'NoBlocks',
                handle: '2',
                ownerHandle: '0',
                DIMLDRBLK: 0x2a,
                DIMBLK: 0x2b
              }
            ]
          }
        }
      },
      db
    )

    const style = db.tables.dimStyleTable.getAt('NoBlocks')
    expect(style?.dimldrblk).toBe('')
    expect(style?.dimblk).toBe('')
  })

  it('maps $DIMSTYLE from the DWG header onto db.dimstyle', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const withStyle = new AcDbDatabase()
    converter.processHeaderPublic({ header: { DIMSTYLE: '1-1' } }, withStyle)
    expect(withStyle.dimstyle).toBe('1-1')

    const blank = new AcDbDatabase()
    converter.processHeaderPublic({ header: { DIMSTYLE: '  ' } }, blank)
    expect(blank.dimstyle).toBe('Standard')

    const missing = new AcDbDatabase()
    converter.processHeaderPublic({ header: {} }, missing)
    expect(missing.dimstyle).toBe('Standard')
  })

  it('maps UCS header vars and derives WORLDUCS', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })

    const world = new AcDbDatabase()
    converter.processHeaderPublic({ header: {} }, world)
    expect(world.ucsbase).toBe('')
    expect(world.ucsname).toBe('')
    expect(world.ucsorg.equals({ x: 0, y: 0, z: 0 })).toBe(true)
    expect(world.ucsxdir.equals({ x: 1, y: 0, z: 0 })).toBe(true)
    expect(world.ucsydir.equals({ x: 0, y: 1, z: 0 })).toBe(true)
    expect(world.worlducs).toBe(1)

    const custom = new AcDbDatabase()
    converter.processHeaderPublic(
      {
        header: {
          UCSBASE: 'BaseUCS',
          UCSNAME: 'MyUCS',
          UCSORG: { x: 10, y: 20, z: 30 },
          UCSXDIR: { x: 0, y: 1, z: 0 },
          UCSYDIR: { x: -1, y: 0, z: 0 }
        }
      },
      custom
    )
    expect(custom.ucsbase).toBe('BaseUCS')
    expect(custom.ucsname).toBe('MyUCS')
    expect(custom.ucsorg.equals({ x: 10, y: 20, z: 30 })).toBe(true)
    expect(custom.ucsxdir.equals({ x: 0, y: 1, z: 0 })).toBe(true)
    expect(custom.ucsydir.equals({ x: -1, y: 0, z: 0 })).toBe(true)
    expect(custom.worlducs).toBe(0)
  })

  it('maps UCSFOLLOW and UCSICON onto *Active VPORT ObjectARX properties', () => {
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const db = new AcDbDatabase()

    converter.processViewportsPublic(
      {
        tables: {
          VPORT: {
            entries: [
              {
                name: ACTIVE_VPORT_NAME,
                handle: '1',
                standardFlag: 0x8,
                ucsIconSetting: 1,
                center: { x: 0, y: 0 },
                lowerLeftCorner: { x: 0, y: 0 },
                upperRightCorner: { x: 1, y: 1 }
              }
            ]
          }
        }
      },
      db
    )

    const active = db.tables.viewportTable.getActiveVport()
    expect(active?.ucsFollowMode).toBe(true)
    expect(active?.iconEnabled).toBe(true)
    expect(active?.iconAtOrigin).toBe(false)
    expect(active?.getUcsIconSysVar()).toBe(1)
    const manager = AcDbSysVarManager.instance()
    expect(manager.getVar(AcDbSystemVariables.UCSFOLLOW, db)).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.UCSICON, db)).toBe(1)
  })

  it('keeps CMC RGB for layers when libredwg leaves colorIndex at 256', () => {
    // libredwg-web convertLayer leaves colorIndex=256 for method 0xC2 and puts
    // the CMC RGB in `color`. Mapping 256 to ByLayer made legend fills white.
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    converter.processLayersPublic(
      {
        tables: {
          LAYER: {
            entries: [
              {
                name: '0道路填充',
                handle: '1',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 256,
                color: 0xff7fbf,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 1
              },
              {
                name: '0草地填充',
                handle: '2',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 70,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 1
              }
            ]
          }
        }
      },
      db
    )

    const road = db.tables.layerTable.getAt('0道路填充')
    expect(road).toBeTruthy()
    expect(road!.color.colorMethod).toBe(AcCmColorMethod.ByColor)
    expect(road!.color.RGB).toBe(0xff7fbf)
    expect(road!.color.isByLayer).toBe(false)

    const grass = db.tables.layerTable.getAt('0草地填充')
    expect(grass).toBeTruthy()
    expect(grass!.color.colorIndex).toBe(70)
  })

  it('treats all layers as plottable for pre-R2000 DWGs (no DXF 290)', () => {
    // LibreDWG leaves LAYER.plotflag at 0 for R14; that must not hide the
    // drawing when the host opens with drawNoPlotLayers: false.
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    converter.processLayersPublic(
      {
        header: { ACADVER: 'AC1014' },
        tables: {
          LAYER: {
            entries: [
              {
                name: '0',
                handle: '1',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 7,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 0
              },
              {
                name: 'AXES',
                handle: '2',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 1,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 0
              }
            ]
          }
        }
      },
      db
    )

    expect(db.tables.layerTable.getAt('0')!.isPlottable).toBe(true)
    expect(db.tables.layerTable.getAt('AXES')!.isPlottable).toBe(true)
  })

  it('does not treat pre-R13 ACADVER strings as R2000+', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    converter.processLayersPublic(
      {
        header: { ACADVER: 'AC2.10' },
        tables: {
          LAYER: {
            entries: [
              {
                name: '0',
                handle: '1',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 7,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 0
              }
            ]
          }
        }
      },
      db
    )

    expect(db.tables.layerTable.getAt('0')!.isPlottable).toBe(true)
  })

  it('treats all-zero plotFlags as missing when ACADVER is absent', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    converter.processLayersPublic(
      {
        header: {},
        tables: {
          LAYER: {
            entries: [
              {
                name: '0',
                handle: '1',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 7,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 0
              }
            ]
          }
        }
      },
      db
    )

    expect(db.tables.layerTable.getAt('0')!.isPlottable).toBe(true)
  })

  it('honors plotFlag for R2000+ DWGs', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    converter.processLayersPublic(
      {
        header: { ACADVER: 'AC1015' },
        tables: {
          LAYER: {
            entries: [
              {
                name: '0',
                handle: '1',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 7,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 1
              },
              {
                name: 'DEFPOINTS',
                handle: '2',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 7,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 0
              }
            ]
          }
        }
      },
      db
    )

    expect(db.tables.layerTable.getAt('0')!.isPlottable).toBe(true)
    expect(db.tables.layerTable.getAt('DEFPOINTS')!.isPlottable).toBe(false)
  })

  it('keeps ByBlock when colorIndex is 0 even if color defaults to white', () => {
    // libredwg convertLayer defaults color to 0xffffff; the 0xc3/ByBlock path
    // only sets colorIndex=0 and leaves that default rgb in place.
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })

    converter.processLayersPublic(
      {
        tables: {
          LAYER: {
            entries: [
              {
                name: 'ByBlockLayer',
                handle: '1',
                ownerHandle: '0',
                standardFlag: 0,
                colorIndex: 0,
                color: 0xffffff,
                lineType: 'Continuous',
                lineweight: -1,
                frozen: false,
                off: false,
                frozenInNew: false,
                locked: false,
                plotFlag: 1
              }
            ]
          }
        }
      },
      db
    )

    const layer = db.tables.layerTable.getAt('ByBlockLayer')
    expect(layer).toBeTruthy()
    expect(layer!.color.isByBlock).toBe(true)
    expect(layer!.color.colorIndex).toBe(0)
  })

  it('links paper layouts via paperSpaceTableId when BLOCK_RECORD.layout is empty', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    const paper = db.tables.blockTable.getAt(
      AcDbBlockTableRecord.PAPER_SPACE_NAME_PREFIX
    )
    expect(paper).toBeTruthy()
    paper!.objectId = '15'
    paper!.layoutId = ''

    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processObjectsPublic(
      {
        objects: {
          DICTIONARY: [],
          GROUP: [],
          XRECORD: [],
          LAYOUT: [
            {
              handle: '6D',
              ownerHandle: '6B',
              layoutName: 'Model',
              tabOrder: 0,
              minLimit: { x: 0, y: 0 },
              maxLimit: { x: 12, y: 9 },
              minExtent: { x: 0, y: 0, z: 0 },
              maxExtent: { x: 0, y: 0, z: 0 },
              paperSpaceTableId: '18',
              viewportId: ''
            },
            {
              handle: '6E',
              ownerHandle: '6B',
              layoutName: 'Layout1',
              tabOrder: 1,
              minLimit: { x: 0, y: 0 },
              maxLimit: { x: 420, y: 297 },
              minExtent: { x: 0, y: 0, z: 0 },
              maxExtent: { x: 1, y: 1, z: 0 },
              paperSpaceTableId: '15',
              viewportId: ''
            }
          ],
          IMAGEDEF: [],
          LAYER_FILTER: [],
          LAYER_INDEX: [],
          MLEADERSTYLE: [],
          SPATIAL_FILTER: []
        },
        tables: {
          BLOCK_RECORD: { entries: [] }
        }
      },
      db
    )

    const layout1 = db.objects.layout.getAt('Layout1')
    expect(layout1?.blockTableRecordId).toBe('15')
    expect(paper!.layoutId).toBe(layout1!.objectId)
  })

  it('ignores paperSpaceTableId that points at a non-paper-space BTR', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    const modelSpace = db.tables.blockTable.modelSpace
    const paper = db.tables.blockTable.getAt(
      AcDbBlockTableRecord.PAPER_SPACE_NAME_PREFIX
    )
    expect(paper).toBeTruthy()
    paper!.layoutId = ''

    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processObjectsPublic(
      {
        objects: {
          DICTIONARY: [],
          GROUP: [],
          XRECORD: [],
          LAYOUT: [
            {
              handle: '6E',
              ownerHandle: '6B',
              layoutName: 'Layout1',
              tabOrder: 1,
              minLimit: { x: 0, y: 0 },
              maxLimit: { x: 420, y: 297 },
              minExtent: { x: 0, y: 0, z: 0 },
              maxExtent: { x: 1, y: 1, z: 0 },
              paperSpaceTableId: modelSpace.objectId,
              viewportId: ''
            }
          ],
          IMAGEDEF: [],
          LAYER_FILTER: [],
          LAYER_INDEX: [],
          MLEADERSTYLE: [],
          SPATIAL_FILTER: []
        },
        tables: {
          BLOCK_RECORD: { entries: [] }
        }
      },
      db
    )

    const layout1 = db.objects.layout.getAt('Layout1')
    expect(layout1?.blockTableRecordId).toBe(paper!.objectId)
    expect(paper!.layoutId).toBe(layout1!.objectId)
  })

  it('stores TOLERANCE (FCF) contexts in objectContextData', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processObjectsPublic(
      {
        objects: {
          DICTIONARY: [],
          GROUP: [],
          XRECORD: [],
          LAYOUT: [],
          IMAGEDEF: [],
          LAYER_FILTER: [],
          LAYER_INDEX: [],
          MLEADERSTYLE: [],
          SPATIAL_FILTER: [],
          FCFOBJECTCONTEXTDATA: [
            {
              handle: '1DC2',
              ownerHandle: '1DC1',
              classVersion: 3,
              isDefault: true,
              scaleHandle: '20F',
              location: { x: 235.28, y: 161.49, z: 0 },
              horizontalDirection: { x: 1, y: 0, z: 0 }
            }
          ]
        },
        tables: {
          BLOCK_RECORD: { entries: [] }
        }
      },
      db
    )

    const context = db.objects.objectContextData.getAt('1DC2')
    expect(context).toBeInstanceOf(AcDbAnnotScaleObjectContextData)
    const fcf = context as AcDbAnnotScaleObjectContextData
    expect(fcf.scaleId).toBe('20F')
    expect(fcf.isDefault).toBe(true)
    expect(fcf.classVersion).toBe(3)
  })

  it('reads annotative contexts and SCALE objects under libredwg-web field names', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    const base = { classVersion: 4, isDefault: true, scaleHandle: '20F' }
    converter.processObjectsPublic(
      {
        objects: {
          DICTIONARY: [],
          GROUP: [],
          XRECORD: [],
          LAYOUT: [],
          IMAGEDEF: [],
          LAYER_FILTER: [],
          LAYER_INDEX: [],
          MLEADERSTYLE: [],
          SPATIAL_FILTER: [],
          SCALE: [
            {
              handle: '20F',
              ownerHandle: '2F',
              flag: 0,
              name: '2:1',
              paperUnits: 2,
              drawingUnits: 1,
              isUnitScale: false
            }
          ],
          MTEXTOBJECTCONTEXTDATA: [
            {
              ...base,
              handle: 'A1',
              ownerHandle: 'A0',
              attachmentPoint: 5,
              xAxisDirection: { x: 0, y: 1, z: 0 },
              insertionPoint: { x: 1, y: 2, z: 0 },
              rectWidth: 30,
              rectHeight: 4,
              extentsWidth: 28,
              extentsHeight: 3,
              columnType: 0
            }
          ],
          TEXTOBJECTCONTEXTDATA: [
            {
              ...base,
              handle: 'B1',
              ownerHandle: 'B0',
              horizontalMode: 1,
              rotation: 0.5,
              insertionPoint: { x: 3, y: 4 },
              alignmentPoint: { x: 5, y: 6 }
            }
          ],
          BLKREFOBJECTCONTEXTDATA: [
            {
              ...base,
              handle: 'C1',
              ownerHandle: 'C0',
              rotation: 0.25,
              insertionPoint: { x: 7, y: 8, z: 0 },
              scaleFactor: { x: 2, y: 3, z: 4 }
            }
          ],
          ALDIMOBJECTCONTEXTDATA: [
            {
              ...base,
              handle: 'D1',
              ownerHandle: 'D0',
              blockHandle: '2A3',
              textPosition: { x: 9, y: 10 },
              dimensionLinePoint: { x: 11, y: 12, z: 0 }
            }
          ]
        },
        tables: {
          BLOCK_RECORD: { entries: [{ handle: '2A3', name: '*D7' }] }
        }
      },
      db
    )

    const scale = db.objects.scale.getAt('2:1')
    expect(scale).toBeInstanceOf(AcDbScale)
    expect(scale?.objectId).toBe('20F')
    expect(scale?.scaleFactor).toBeCloseTo(0.5)

    const contexts = db.objects.objectContextData
    const mtext = contexts.getAt('A1') as AcDbMTextObjectContextData
    expect(mtext).toBeInstanceOf(AcDbMTextObjectContextData)
    expect(mtext.scaleId).toBe('20F')
    expect(mtext.attachmentPoint).toBe(5)
    expect(mtext.direction.y).toBe(1)
    expect(mtext.insertionPoint.x).toBe(1)
    expect(mtext.definedWidth).toBe(30)
    expect(mtext.definedHeight).toBe(4)

    const text = contexts.getAt('B1') as AcDbTextObjectContextData
    expect(text).toBeInstanceOf(AcDbTextObjectContextData)
    expect(text.position.x).toBe(3)
    expect(text.position.y).toBe(4)
    expect(text.alignmentPoint.x).toBe(5)

    const blkRef = contexts.getAt('C1') as AcDbBlkRefObjectContextData
    expect(blkRef).toBeInstanceOf(AcDbBlkRefObjectContextData)
    expect(blkRef.position.x).toBe(7)
    expect([blkRef.scaleX, blkRef.scaleY, blkRef.scaleZ]).toEqual([2, 3, 4])

    const dim = contexts.getAt('D1') as AcDbDimensionObjectContextData
    expect(dim).toBeInstanceOf(AcDbDimensionObjectContextData)
    expect(dim.blockName).toBe('*D7')
    expect(dim.definitionPoint.x).toBe(9)
    expect(dim.hasDimLinePoint).toBe(true)
    expect(dim.dimLinePoint.y).toBe(12)
  })

  it('converts GROUP objects and renames from ACAD_GROUP', () => {
    const db = new AcDbDatabase()
    const converter = new TestLibreDwgConverter({ useWorker: false })
    converter.processObjectsPublic(
      {
        objects: {
          DICTIONARY: [
            {
              handle: 'C',
              ownerHandle: '0',
              entries: { ACAD_GROUP: 'D' }
            },
            {
              handle: 'D',
              ownerHandle: 'C',
              entries: { MyGroup: 'G1' }
            }
          ],
          GROUP: [
            {
              handle: 'G1',
              ownerHandle: 'D',
              description: 'Door tags',
              unnamed: false,
              selectable: true,
              objectHandles: ['E1', 'E2']
            }
          ],
          XRECORD: [],
          LAYOUT: [],
          IMAGEDEF: [],
          LAYER_FILTER: [],
          LAYER_INDEX: [],
          MLEADERSTYLE: [],
          SPATIAL_FILTER: []
        },
        tables: {
          BLOCK_RECORD: { entries: [] }
        }
      },
      db
    )

    const group = db.objects.group.getAt('MyGroup')
    expect(group).toBeTruthy()
    expect(group!.name).toBe('MyGroup')
    expect(group!.description).toBe('Door tags')
    expect(group!.entityIds).toEqual(['E1', 'E2'])
    expect(group!.selectable).toBe(true)
  })

  it('converts SORTENTSTABLE and attaches ACAD_SORTENTS to its block record', () => {
    const db = new AcDbDatabase()
    const modelSpace = db.tables.blockTable.modelSpace
    const btrHandle = modelSpace.objectId
    const converter = new TestLibreDwgConverter({ useWorker: false })

    converter.processObjectsPublic(
      {
        objects: {
          DICTIONARY: [
            {
              handle: '15D',
              ownerHandle: btrHandle,
              entries: { ACAD_SORTENTS: '23F' }
            }
          ],
          GROUP: [],
          SORTENTSTABLE: [
            {
              handle: '23F',
              ownerHandle: '15D',
              blockOwnerHandle: btrHandle,
              ents: [
                { entityHandle: '238', sortHandle: '251' },
                { entityHandle: '247', sortHandle: '248' }
              ]
            }
          ],
          XRECORD: [],
          LAYOUT: [],
          IMAGEDEF: [],
          LAYER_FILTER: [],
          LAYER_INDEX: [],
          MLEADERSTYLE: [],
          SPATIAL_FILTER: []
        },
        tables: {
          BLOCK_RECORD: {
            entries: [
              {
                name: '*Model_Space',
                handle: btrHandle,
                ownerHandle: db.tables.blockTable.objectId,
                extensionDictionary: '15D',
                flags: 0,
                basePoint: { x: 0, y: 0, z: 0 },
                layout: '0',
                insertionUnits: 0,
                explodability: 1,
                scalability: 0,
                entities: []
              }
            ]
          }
        }
      },
      db
    )

    const sortents = modelSpace.getSortentsTable(false)
    expect(sortents).toBeDefined()
    expect(sortents!.objectId).toBe('23F')
    expect(sortents!.getSortHandle('238')).toBe('251')
    expect(sortents!.getSortHandle('247')).toBe('248')
    expect(
      sortents!
        .orderItemsByHandle(
          [{ handle: '238' }, { handle: '247' }, { handle: '271' }],
          item => item.handle
        )
        .map(item => item.handle)
    ).toEqual(['247', '238', '271'])
  })
})
