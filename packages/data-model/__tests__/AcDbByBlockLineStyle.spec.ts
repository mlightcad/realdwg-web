import { AcCmColor } from '@mlightcad/common'
import { AcGePoint3d } from '@mlightcad/geometry-engine'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import {
  AcDbBlockReference,
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbEntity,
  AcDbLayerTableRecord,
  AcDbLine
} from '../src'
import { AcDbRenderingCache } from '../src/misc/AcDbRenderingCache'

interface DrawnLine {
  lineType: string
  lineWeight: number
}

function createRenderer() {
  const drawn: DrawnLine[] = []
  const createGroup = (): Record<string, unknown> => ({
    applyMatrix: jest.fn(),
    addChild: jest.fn(),
    userData: {},
    fastDeepClone: () => createGroup()
  })
  const renderer = {
    subEntityTraits: {} as {
      lineType: { name: string }
      lineWeight: number
    },
    context: {},
    group: () => createGroup(),
    lines: () => {
      drawn.push({
        lineType: renderer.subEntityTraits.lineType.name,
        lineWeight: renderer.subEntityTraits.lineWeight
      })
      return createGroup()
    }
  }
  return { renderer, drawn }
}

function createDatabase() {
  const db = new AcDbDatabase()
  db.createDefaultData()
  db.tables.layerTable.add(
    new AcDbLayerTableRecord({
      name: 'HEAVY',
      linetype: 'DASHED',
      lineWeight: AcGiLineWeight.LineWeight050,
      color: new AcCmColor().setRGBValue(0xff0000),
      standardFlags: 0,
      isOff: false,
      isPlottable: true
    })
  )
  return db
}

function addBlock(db: AcDbDatabase, name: string, ...entities: AcDbEntity[]) {
  const block = new AcDbBlockTableRecord()
  block.name = name
  db.tables.blockTable.add(block)
  block.appendEntity(entities)
}

function createLine(lineType: string, lineWeight: AcGiLineWeight) {
  const line = new AcDbLine(new AcGePoint3d(), new AcGePoint3d(1, 0, 0))
  line.layer = '0'
  line.color = new AcCmColor().setRGBValue(0x00ff00)
  line.lineType = lineType
  line.lineWeight = lineWeight
  return line
}

function createInsert(
  name: string,
  lineType: string,
  lineWeight: AcGiLineWeight
) {
  const insert = new AcDbBlockReference(name)
  insert.layer = 'HEAVY'
  insert.lineType = lineType
  insert.lineWeight = lineWeight
  return insert
}

function addInsert(db: AcDbDatabase, insert: AcDbBlockReference) {
  db.tables.blockTable.modelSpace.appendEntity(insert)
  return insert
}

describe('ByBlock linetype and lineweight', () => {
  beforeEach(() => AcDbRenderingCache.instance.clear())

  it('inherits explicit values and restores the block entity', () => {
    const db = createDatabase()
    const line = createLine('ByBlock', AcGiLineWeight.ByBlock)
    addBlock(db, 'B', line)
    const insert = addInsert(
      db,
      createInsert('B', 'HIDDEN', AcGiLineWeight.LineWeight030)
    )

    const { renderer, drawn } = createRenderer()
    insert.worldDraw(renderer as never)

    expect(drawn).toEqual([
      { lineType: 'HIDDEN', lineWeight: AcGiLineWeight.LineWeight030 }
    ])
    expect(line.lineType).toBe('ByBlock')
    expect(line.lineWeight).toBe(AcGiLineWeight.ByBlock)
  })

  it('resolves a ByLayer reference through the layer of the reference', () => {
    const db = createDatabase()
    addBlock(db, 'B', createLine('ByBlock', AcGiLineWeight.ByBlock))
    const insert = addInsert(
      db,
      createInsert('B', 'ByLayer', AcGiLineWeight.ByLayer)
    )

    const { renderer, drawn } = createRenderer()
    insert.worldDraw(renderer as never)

    expect(drawn).toEqual([
      { lineType: 'DASHED', lineWeight: AcGiLineWeight.LineWeight050 }
    ])
  })

  it('inherits through nested ByBlock references', () => {
    const db = createDatabase()
    addBlock(db, 'INNER', createLine('ByBlock', AcGiLineWeight.ByBlock))
    addBlock(
      db,
      'OUTER',
      createInsert('INNER', 'ByBlock', AcGiLineWeight.ByBlock)
    )
    const insert = addInsert(
      db,
      createInsert('OUTER', 'HIDDEN', AcGiLineWeight.LineWeight030)
    )

    const { renderer, drawn } = createRenderer()
    insert.worldDraw(renderer as never)

    expect(drawn).toEqual([
      { lineType: 'HIDDEN', lineWeight: AcGiLineWeight.LineWeight030 }
    ])
  })

  it('shares templates only between references with the same values', () => {
    const db = createDatabase()
    addBlock(db, 'B', createLine('ByBlock', AcGiLineWeight.ByBlock))
    const thin = addInsert(
      db,
      createInsert('B', 'HIDDEN', AcGiLineWeight.LineWeight030)
    )
    const thick = addInsert(
      db,
      createInsert('B', 'HIDDEN', AcGiLineWeight.LineWeight100)
    )

    const { renderer, drawn } = createRenderer()
    thin.worldDraw(renderer as never)
    thick.worldDraw(renderer as never)
    thin.worldDraw(renderer as never)

    expect(drawn.map(line => line.lineWeight)).toEqual([
      AcGiLineWeight.LineWeight030,
      AcGiLineWeight.LineWeight100
    ])
  })

  it('leaves other entities alone and keeps sharing their template', () => {
    const db = createDatabase()
    addBlock(db, 'B', createLine('CENTER', AcGiLineWeight.LineWeight013))
    const first = addInsert(
      db,
      createInsert('B', 'HIDDEN', AcGiLineWeight.LineWeight030)
    )
    const second = addInsert(
      db,
      createInsert('B', 'DASHED', AcGiLineWeight.LineWeight100)
    )

    const { renderer, drawn } = createRenderer()
    first.worldDraw(renderer as never)
    second.worldDraw(renderer as never)

    expect(drawn).toEqual([
      { lineType: 'CENTER', lineWeight: AcGiLineWeight.LineWeight013 }
    ])
  })
})
