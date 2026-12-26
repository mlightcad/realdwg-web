import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import { acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbFileType } from '../src/database/AcDbDatabaseConverterManager'
import { AcDbBlockReference, AcDbEntity, AcDbLine } from '../src/entity'

type Groups = Array<string | number>

const POINT = [10, 0, 20, 0, 30, 0]
const SEGMENT = [...POINT, 11, 10, 21, 0, 31, 0]

/** What an entity gets for the groups its DXF record leaves out. */
const FILE_DEFAULTS = {
  lineType: 'ByLayer',
  linetypeScale: 1,
  lineWeight: AcGiLineWeight.ByLayer
}

/** The settings for new entities in the header of every test file. */
const NEW_ENTITY_SETTINGS = {
  lineType: 'DASHED',
  linetypeScale: 5,
  lineWeight: AcGiLineWeight.LineWeight100
}

function entity(type: string, common: Groups, ...body: Groups): Groups {
  return [0, type, 100, 'AcDbEntity', 8, '0', ...common, ...body]
}

function line(common: Groups = []): Groups {
  return entity('LINE', common, 100, 'AcDbLine', ...SEGMENT)
}

function blockRecord(name: string, handle: string): Groups {
  return [
    ...[0, 'BLOCK_RECORD', 5, handle, 100, 'AcDbSymbolTableRecord'],
    ...[100, 'AcDbBlockTableRecord', 2, name]
  ]
}

function block(name: string, handle: string, ...entities: Groups[]): Groups {
  return [
    ...[0, 'BLOCK', 330, handle, 100, 'AcDbEntity', 8, '0'],
    ...[100, 'AcDbBlockBegin', 2, name, 70, 0, ...POINT, 3, name, 1, ''],
    ...entities.flat(),
    ...[0, 'ENDBLK', 330, handle, 100, 'AcDbEntity', 8, '0'],
    ...[100, 'AcDbBlockEnd']
  ]
}

async function readText(text: string) {
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  const bytes = new TextEncoder().encode(text)
  await db.read(
    bytes.buffer as ArrayBuffer,
    { readOnly: true },
    AcDbFileType.DXF
  )
  return db
}

function readDrawing(entities: Groups[], blockEntities: Groups[] = []) {
  const groups: Groups = [
    ...[0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1015'],
    ...[9, '$CELTYPE', 6, 'DASHED', 9, '$CELTSCALE', 40, 5],
    ...[9, '$CELWEIGHT', 370, 100, 0, 'ENDSEC'],
    ...[0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1],
    ...[0, 'LTYPE', 100, 'AcDbSymbolTableRecord'],
    ...[100, 'AcDbLinetypeTableRecord', 2, 'DASHED', 70, 0, 3, '', 72, 65],
    ...[73, 2, 40, 3, 49, 2, 74, 0, 49, -1, 74, 0, 0, 'ENDTAB'],
    ...[0, 'TABLE', 2, 'BLOCK_RECORD', 70, 3],
    ...blockRecord('*Model_Space', '20'),
    ...blockRecord('*Paper_Space', '24'),
    ...blockRecord('PART', '28'),
    ...[0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'BLOCKS'],
    ...block('*Model_Space', '20'),
    ...block('*Paper_Space', '24'),
    ...block('PART', '28', ...blockEntities),
    ...[0, 'ENDSEC'],
    ...[0, 'SECTION', 2, 'ENTITIES', ...entities.flat(), 0, 'ENDSEC'],
    ...[0, 'EOF']
  ]
  return readText(groups.join('\n') + '\n')
}

function entitiesOf(db: AcDbDatabase, block: string): AcDbEntity[] {
  return [...db.tables.blockTable.getAt(block)!.newIterator()]
}

function common({ lineType, linetypeScale, lineWeight }: AcDbEntity) {
  return { lineType, linetypeScale, lineWeight }
}

/** Groups 6, 48 and 370 of the first LINE record. */
function writtenGroups(dxf: string): string[] {
  const lines = dxf.split(/\r?\n/).map(text => text.trim())
  const found: string[] = []
  let inLine = false
  for (let i = 0; i + 1 < lines.length; i += 2) {
    if (lines[i] === '0') {
      if (inLine) break
      inLine = lines[i + 1] === 'LINE'
    } else if (inLine && ['6', '48', '370'].includes(lines[i])) {
      found.push(`${lines[i]}=${lines[i + 1]}`)
    }
  }
  return found
}

describe('DXF entities that omit common groups', () => {
  it.each([
    ['linetype (6)', [48, 2, 370, 50], 'lineType', 'ByLayer'],
    ['linetype scale (48)', [6, 'DASHED', 370, 50], 'linetypeScale', 1],
    ['lineweight (370)', [6, 'DASHED', 48, 2], 'lineWeight', -1]
  ] as const)('does not take the %s from the header', async (...args) => {
    const [, groups, property, expected] = args
    const db = await readDrawing([line([...groups])])
    const [entity] = entitiesOf(db, '*Model_Space')

    expect(common(entity)).toEqual({
      lineType: 'DASHED',
      linetypeScale: 2,
      lineWeight: AcGiLineWeight.LineWeight050,
      [property]: expected
    })
  })

  it('keeps groups that are present, including ByBlock', async () => {
    const db = await readDrawing([
      line([6, 'DASHED', 48, 5, 370, 100]),
      line([6, 'ByBlock', 48, 0.5, 370, -2])
    ])

    expect(entitiesOf(db, '*Model_Space').map(common)).toEqual([
      NEW_ENTITY_SETTINGS,
      {
        lineType: 'ByBlock',
        linetypeScale: 0.5,
        lineWeight: AcGiLineWeight.ByBlock
      }
    ])
  })

  it.each([
    ['POLYLINE', [66, 1, ...POINT, 0, 'VERTEX', 8, '0', ...POINT, 0, 'SEQEND']],
    [
      'DIMENSION',
      [
        ...[100, 'AcDbDimension', ...POINT, 70, 33, 3, 'STANDARD'],
        ...[100, 'AcDbAlignedDimension', 13, 0, 23, 0, 14, 1, 24, 0]
      ]
    ],
    ['LEADER', [100, 'AcDbLeader', 71, 1, 76, 2, ...POINT, 10, 5, 20, 5]],
    ['VIEWPORT', [100, 'AcDbViewport', ...POINT, 40, 1, 41, 1, 68, 1, 69, 2]],
    ['MTEXT', [100, 'AcDbMText', ...POINT, 40, 1, 1, 'A']],
    ['CUSTOM_ENTITY', [100, 'AcDbCustomEntity', 40, 1]]
  ])('applies the defaults to %s', async (type, body) => {
    const db = await readDrawing([entity(type, [], ...body)])
    const [read] = entitiesOf(db, '*Model_Space')

    expect(read.dxfTypeName).toBe(type)
    expect(common(read)).toEqual(FILE_DEFAULTS)
  })

  it('applies the defaults to INSERT, ATTRIB and block contents', async () => {
    const attrib = entity(
      'ATTRIB',
      [],
      ...[100, 'AcDbText', ...POINT, 40, 1, 1, 'A'],
      ...[100, 'AcDbAttribute', 2, 'TAG', 70, 0]
    )
    const insert = entity(
      'INSERT',
      [66, 1],
      ...[100, 'AcDbBlockReference', 2, 'PART', ...POINT]
    )
    const db = await readDrawing(
      [[...insert, ...attrib, 0, 'SEQEND']],
      [line()]
    )
    const [reference] = entitiesOf(db, '*Model_Space') as AcDbBlockReference[]
    const attributes = [...reference.attributeIterator()]

    expect(common(reference)).toEqual(FILE_DEFAULTS)
    expect(attributes.map(common)).toEqual([FILE_DEFAULTS])
    expect(entitiesOf(db, 'PART').map(common)).toEqual([FILE_DEFAULTS])
  })

  it('applies the defaults in paper space and without subclass markers', async () => {
    const db = await readDrawing([
      line([67, 1]),
      [0, 'LINE', 8, '0', ...SEGMENT]
    ])

    expect(entitiesOf(db, '*Paper_Space').map(common)).toEqual([FILE_DEFAULTS])
    expect(entitiesOf(db, '*Model_Space').map(common)).toEqual([FILE_DEFAULTS])
  })

  it('applies the defaults without the AcDbEntity marker', async () => {
    const db = await readDrawing([[0, 'LINE', 100, 'AcDbLine', ...SEGMENT]])
    const [read] = entitiesOf(db, '*Model_Space')

    expect(read.dxfTypeName).toBe('LINE')
    expect(common(read)).toEqual(FILE_DEFAULTS)
    expect(read.color.isByLayer).toBe(true)
  })

  it('still gives the header settings to entities created in code', async () => {
    const db = await readDrawing([line()])
    const created = new AcDbLine({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })
    db.tables.blockTable.modelSpace.appendEntity(created)

    expect(common(created)).toEqual(NEW_ENTITY_SETTINGS)
  })

  it('writes the defaults back to DXF', async () => {
    const db = await readDrawing([line()])
    const dxf = db.dxfOut(undefined, 16, 'AC1032') as string
    expect(writtenGroups(dxf)).toEqual(['6=ByLayer', '48=1', '370=-1'])

    const reread = await readText(dxf)
    expect(reread.celtype).toBe('DASHED')
    expect(reread.celtscale).toBe(5)
    expect(reread.celweight).toBe(AcGiLineWeight.LineWeight100)
    expect(entitiesOf(reread, '*Model_Space').map(common)).toEqual([
      FILE_DEFAULTS
    ])
  })
})
