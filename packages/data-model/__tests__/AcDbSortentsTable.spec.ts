import {
  AcGePoint2d,
  AcGePoint3d,
  AcGePolyline2d
} from '@mlightcad/geometry-engine'

import { acdbAssignWorkingDatabase } from '../src/base/AcDbObject'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbSystemVariables } from '../src/database/AcDbSystemVariables'
import { AcDbSysVarManager } from '../src/database/AcDbSysVarManager'
import { AcDbNativeDxfConverter } from '../src/dxf/AcDbNativeDxfConverter'
import { AcDbHatch } from '../src/entity/AcDbHatch'
import { AcDbLine } from '../src/entity/AcDbLine'

function createDb(): AcDbDatabase {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbAssignWorkingDatabase(db)
  return db
}

function makeLine(x: number): AcDbLine {
  return new AcDbLine(new AcGePoint3d(x, 0, 0), new AcGePoint3d(x, 10, 0))
}

describe('AcDbSortentsTable and draw-order iteration', () => {
  it('sorts entities by fresh non-entity sort handles while keeping newIterator raw', () => {
    const db = createDb()
    const ms = db.tables.blockTable.modelSpace
    const boundary = makeLine(0)
    const hatchLike = makeLine(5)
    const untouched = makeLine(10)
    boundary.objectId = '238'
    hatchLike.objectId = '247'
    untouched.objectId = '271'
    ms.appendEntity([boundary, hatchLike, untouched])

    const sortents = ms.getSortentsTable(true)!
    // Fresh $HANDSEED sort handles that do not correspond to any entity handle
    // (mirrors AutoCAD gradient.dwg: hatch 247 -> 248, boundary 238 -> 251).
    sortents.setSortHandle('238', '251')
    sortents.setSortHandle('247', '248')

    expect(
      ms
        .newIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['238', '247', '271'])
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['247', '238', '271'])

    // Disabling $SORTENTS falls back to raw storage order.
    db.sortents = 0
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['238', '247', '271'])
  })

  it('matches AutoCAD SORTENTSTABLE handle-swap samples', () => {
    const db = createDb()
    const ms = db.tables.blockTable.modelSpace
    const handles = ['4A', '4B', '4C', '4D', '4E']
    ms.appendEntity(
      handles.map((handle, index) => {
        const line = makeLine(index)
        line.objectId = handle
        return line
      })
    )
    const sortents = ms.getSortentsTable(true)!

    // ObjectARX: send the last entity to the back by remapping every handle.
    sortents.setEntries([
      { entityId: '4E', sortHandle: '4A' },
      { entityId: '4A', sortHandle: '4B' },
      { entityId: '4B', sortHandle: '4C' },
      { entityId: '4C', sortHandle: '4D' },
      { entityId: '4D', sortHandle: '4E' }
    ])
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['4E', '4A', '4B', '4C', '4D'])

    // ObjectARX: swap the last two entities and leave the rest in natural order.
    sortents.setEntries([
      { entityId: '4E', sortHandle: '4D' },
      { entityId: '4D', sortHandle: '4E' }
    ])
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['4A', '4B', '4C', '4E', '4D'])
  })

  it('supports moveBelow, moveAbove, moveToBottom, moveToTop, and swapOrder without handle collisions', () => {
    const db = createDb()
    const ms = db.tables.blockTable.modelSpace
    const outer = makeLine(0)
    const island = makeLine(1)
    const note = makeLine(2)
    const hatch = makeLine(3)
    // Adjacent handles with zero free gap between outer, island, note, hatch.
    outer.objectId = '100'
    island.objectId = '101'
    note.objectId = '102'
    hatch.objectId = '103'
    ms.appendEntity([outer, island, note, hatch])

    const sortents = ms.getSortentsTable(true)!

    // Send behind multiple boundaries -> must precede the earliest boundary.
    sortents.moveBelow([hatch.objectId], [island.objectId, outer.objectId])
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['103', '100', '101', '102'])

    // Bring in front of multiple boundaries -> must follow the latest boundary
    // while still staying behind later `note`.
    sortents.moveAbove([hatch.objectId], [outer.objectId, island.objectId])
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['100', '101', '103', '102'])

    sortents.moveToTop([outer.objectId])
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['101', '103', '102', '100'])

    sortents.moveToBottom([outer.objectId])
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['100', '101', '103', '102'])

    sortents.swapOrder('100', '102')
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(['102', '101', '103', '100'])
  })

  it('round-trips BTR ACAD_SORTENTS and $SORTENTS through DXF and emits batched appends in draw order', async () => {
    const db = createDb()
    db.sortents = 48
    const ms = db.tables.blockTable.modelSpace
    const first = makeLine(0)
    const second = makeLine(5)
    const third = makeLine(10)
    ms.appendEntity([first, second, third])

    const sortents = ms.getSortentsTable(true)!
    sortents.moveBelow([third.objectId], [first.objectId])
    const expectedOrder = [third.objectId, first.objectId, second.objectId]
    expect(
      ms
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(expectedOrder)

    const dxf = db.dxfOut()
    expect(dxf).toContain('$SORTENTS')

    const reopened = new AcDbDatabase()
    acdbAssignWorkingDatabase(reopened)
    const appendedOrder: string[] = []
    reopened.events.entityAppended.addEventListener(({ entity }) => {
      const list = Array.isArray(entity) ? entity : [entity]
      for (const item of list) appendedOrder.push(item.objectId)
    })
    const converter = new AcDbNativeDxfConverter()
    const bytes = typeof dxf === 'string' ? new TextEncoder().encode(dxf) : dxf
    await converter.read(
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer,
      reopened,
      { minimumChunkSize: 2 }
    )

    expect(reopened.sortents).toBe(48)
    expect(
      reopened.tables.blockTable.modelSpace
        .newDrawOrderIterator()
        .toArray()
        .map(e => e.objectId)
    ).toEqual(expectedOrder)
    // Progressive chunked event batch must emit entities in SORTENTSTABLE order.
    expect(appendedOrder).toEqual(expectedOrder)
  })

  it('registers HPDRAWORDER (default 3) and SORTENTS (default 127) in AcDbSysVarManager', () => {
    const db = createDb()
    const mgr = AcDbSysVarManager.instance()
    expect(mgr.getDefaultValue(AcDbSystemVariables.HPDRAWORDER)).toBe(3)
    expect(mgr.getDefaultValue(AcDbSystemVariables.SORTENTS)).toBe(127)

    mgr.setVar(AcDbSystemVariables.HPDRAWORDER, 4, db)
    expect(mgr.getVar(AcDbSystemVariables.HPDRAWORDER, db)).toBe(4)
    expect(() => mgr.setVar(AcDbSystemVariables.HPDRAWORDER, 5, db)).toThrow(
      /HPDRAWORDER/
    )

    mgr.setVar(AcDbSystemVariables.SORTENTS, 0, db)
    expect(db.sortents).toBe(0)
    expect(() => mgr.setVar(AcDbSystemVariables.SORTENTS, 200, db)).toThrow(
      /SORTENTS/
    )

    // Restore session-scoped default for subsequent tests.
    mgr.setVar(AcDbSystemVariables.HPDRAWORDER, 3, db)
  })

  it('keeps AcDbHatch on the ordinary entity drawOrder tier (0)', () => {
    const hatch = new AcDbHatch()
    hatch.patternName = 'SOLID'
    hatch.add(
      new AcGePolyline2d(
        [
          new AcGePoint2d(0, 0),
          new AcGePoint2d(10, 0),
          new AcGePoint2d(10, 10),
          new AcGePoint2d(0, 10)
        ],
        true
      )
    )

    let capturedDrawOrder: number | undefined
    const traits = {
      color: hatch.color,
      layer: '0',
      lineType: { type: 'ByLayer', name: 'Continuous', pattern: [] },
      lineWeight: -1,
      lineTypeScale: 1,
      transparency: hatch.transparency,
      isBackgroundFill: false,
      fillType: { solidFill: true, patternAngle: 0, definitionLines: [] },
      drawOrder: 0
    }
    const renderer = {
      get subEntityTraits() {
        return traits
      },
      area: () => {
        capturedDrawOrder = traits.drawOrder
        return {}
      },
      group: (items: unknown[]) => items[0]
    }
    hatch.subWorldDraw(renderer as never)
    expect(capturedDrawOrder).toBe(0)
  })
})
