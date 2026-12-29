import { AcCmColor } from '@mlightcad/common'
import {
  AcGeLine3d,
  AcGePoint3d,
  AcGeVector3d
} from '@mlightcad/geometry-engine'

import {
  AcDbAlignedDimension,
  AcDbBlockReference,
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbDimStyleTableRecord,
  AcDbEntity,
  AcDbLeader,
  AcDbLine,
  AcDbMInsertBlock,
  AcDbMLeader,
  AcDbMLeaderContentType,
  AcDbOsnapMode,
  AcDbTable,
  AcDbTchOpening
} from '../src'
import { AcDbRenderingCache } from '../src/misc/AcDbRenderingCache'

interface Drawable {
  lines: string[]
}

/** Renderer whose groups list the lines in them by their length. */
function createRenderer() {
  const createGroup = (lines: string[]): Drawable => {
    const group = {
      lines,
      applyMatrix: () => {},
      addChild: (child: Drawable) => lines.push(...child.lines),
      userData: {},
      fastDeepClone: () => createGroup([...lines])
    }
    return group
  }
  return {
    subEntityTraits: {},
    context: {},
    group: jest.fn((children: Drawable[]) =>
      createGroup(children.flatMap(child => child.lines))
    ),
    lines: jest.fn((points: { x: number }[]) =>
      createGroup([String(points[1].x - points[0].x)])
    ),
    area: () => createGroup([]),
    mtext: () => createGroup([])
  }
}

const createLine = (length: number, x = 0, y = 0) =>
  new AcDbLine(new AcGePoint3d(x, y, 0), new AcGePoint3d(x + length, y, 0))

function createInsert(name: string, x = 0, y = 0) {
  const insert = new AcDbBlockReference(name)
  insert.position = new AcGePoint3d(x, y, 0)
  return insert
}

function createMInsert(name: string) {
  const insert = new AcDbMInsertBlock(name)
  insert.rows = insert.columns = 2
  insert.rowSpacing = insert.columnSpacing = 100
  return insert
}

function createDimension(name: string) {
  const dimension = new AcDbAlignedDimension(
    new AcGePoint3d(0, 0, 0),
    new AcGePoint3d(5, 0, 0),
    new AcGePoint3d(0, 3, 0)
  )
  dimension.dimBlockId = name
  return dimension
}

describe('blocks that contain a reference to themselves', () => {
  let db: AcDbDatabase

  beforeEach(() => {
    AcDbRenderingCache.instance.clear()
    db = new AcDbDatabase()
    db.createDefaultData()
  })

  afterEach(() => {
    AcDbRenderingCache.instance.clear()
  })

  function addBlock(name: string, ...entities: AcDbEntity[]) {
    const block = new AcDbBlockTableRecord()
    block.name = name
    db.tables.blockTable.add(block)
    block.appendEntity(entities)
    return block
  }

  function addToModel<T extends AcDbEntity>(entity: T) {
    db.tables.blockTable.modelSpace.appendEntity(entity)
    return entity
  }

  /** Lengths of the lines that `entity` draws, in drawing order. */
  function draw(entity: AcDbEntity, renderer = createRenderer()) {
    const drawable = entity.worldDraw(renderer as never) as unknown as Drawable
    return drawable.lines.join(' ')
  }

  const extentsOf = (entity: AcDbEntity) => {
    const { min, max } = entity.geometricExtents
    return [min.x, min.y, max.x, max.y]
  }

  function snap(entity: AcDbEntity, mode: AcDbOsnapMode, gsMark?: string) {
    const points: AcGePoint3d[] = []
    const origin = new AcGePoint3d()
    entity.subGetOsnapPoints(mode, origin, origin, points, gsMark)
    return points.map(({ x, y }) => [x, y])
  }

  /** A - B - C - A, one line each: 1 in A, 2 in B, 3 in C. */
  function addCycle() {
    addBlock('A', createLine(1), createInsert('B', 0, 10))
    addBlock('B', createInsert('C', 0, 10), createLine(2))
    addBlock('C', createLine(3), createInsert('A', 0, 10))
  }

  describe('drawing', () => {
    it.each([
      ['after its geometry', [createLine(1), createInsert('SELF')]],
      ['before its geometry', [createInsert('SELF'), createLine(1)]],
      ['as an array', [createLine(1), createMInsert('SELF')]]
    ])('draws the rest of a block that inserts itself %s', (_, entities) => {
      addBlock('SELF', ...entities)
      const insert = addToModel(createInsert('SELF'))

      expect(draw(insert)).toBe('1')
      expect(draw(insert)).toBe('1')
    })

    it.each([['A B C'], ['C B A'], ['B A C'], ['HOLDER A B C']])(
      'draws the blocks of a cycle completely in the order %s',
      order => {
        addCycle()
        addBlock('HOLDER', createLine(9), createInsert('B'))
        const expected: Record<string, string> = {
          A: '1 3 2',
          B: '3 1 2',
          C: '3 1 2',
          HOLDER: '9 3 1 2'
        }

        // Twice, the second time from the cache.
        for (const name of [...order.split(' '), ...order.split(' ')]) {
          const insert = addToModel(createInsert(name))
          expect([name, draw(insert)]).toEqual([name, expected[name]])
        }
        expect(draw(addToModel(createInsert('HOLDER')))).toBe(expected.HOLDER)
      }
    )

    it('prebuilds the same templates', async () => {
      addCycle()
      const requestFrame = globalThis.requestAnimationFrame
      globalThis.requestAnimationFrame = callback => {
        callback(0)
        return 0
      }
      try {
        await AcDbRenderingCache.instance.prebuildAll(
          createRenderer() as never,
          db.tables.blockTable.newIterator()
        )
      } finally {
        globalThis.requestAnimationFrame = requestFrame
      }

      expect(draw(addToModel(createInsert('A')))).toBe('1 3 2')
      expect(draw(addToModel(createInsert('B')))).toBe('3 1 2')
      expect(draw(addToModel(createInsert('C')))).toBe('3 1 2')
    })

    it('draws the content once for references to the same block', () => {
      addBlock('SELF', createLine(1), createInsert('SELF'))
      addBlock('HOLDER', createLine(2), createInsert('SELF'))
      const renderer = createRenderer()
      for (let i = 0; i < 5; i++) {
        draw(addToModel(createInsert('HOLDER')), renderer)
      }
      // One line of HOLDER, one of SELF.
      expect(renderer.lines).toHaveBeenCalledTimes(2)
      for (let i = 0; i < 5; i++) {
        draw(addToModel(createInsert('SELF')), renderer)
      }
      expect(renderer.lines).toHaveBeenCalledTimes(3)
    })

    it('draws the content once for references inside other blocks', () => {
      addBlock('SELF', createLine(1), createInsert('SELF'))
      addBlock('HOLDER', createLine(2), createInsert('SELF'))
      addBlock('ROW', createInsert('HOLDER'), createInsert('HOLDER', 5))
      const renderer = createRenderer()

      expect(draw(addToModel(createInsert('ROW')), renderer)).toBe('2 1 2 1')
      expect(renderer.lines).toHaveBeenCalledTimes(2)
    })

    it('does not grow with the number of references to itself', () => {
      const inserts = Array.from({ length: 200 }, () => createInsert('SELF'))
      addBlock('SELF', ...inserts, createLine(1))
      const insert = addToModel(createInsert('SELF'))
      const renderer = createRenderer()

      expect(draw(insert, renderer)).toBe('1')
      expect(renderer.group.mock.calls.length).toBeLessThan(500)
    })

    it('still draws a block that is used more than once', () => {
      addBlock('PART', createLine(1))
      addBlock('ROW', createInsert('PART'), createInsert('PART', 5))
      addBlock('ALL', createInsert('ROW'), createInsert('PART'))
      expect(draw(addToModel(createInsert('ALL')))).toBe('1 1 1')
    })

    it('draws a block again after an exception', () => {
      addBlock('A', createInsert('B'), createLine(1))
      const line = createLine(2)
      addBlock('B', line, createInsert('A'))
      addBlock('*T1', createInsert('B'))
      const insert = addToModel(createInsert('A'))
      const table = addToModel(new AcDbTable('*T1', 1, 1))
      const worldDraw = jest.spyOn(line, 'worldDraw')
      worldDraw.mockImplementation(() => {
        throw new Error('cannot draw')
      })
      expect(() => draw(insert)).toThrow('cannot draw')
      expect(() => draw(table)).toThrow('cannot draw')
      worldDraw.mockRestore()

      expect(draw(insert)).toBe('2 1')
      expect(draw(table)).toBe('2 1')
    })
  })

  it('adds up the extents of what is drawn', () => {
    addCycle()
    addBlock('SELF', createInsert('SELF', 50, 50), createLine(1))

    expect(extentsOf(addToModel(createInsert('SELF')))).toEqual([0, 0, 1, 0])
    expect(extentsOf(addToModel(createInsert('A')))).toEqual([0, 0, 3, 20])
    expect(extentsOf(addToModel(createInsert('B')))).toEqual([0, 0, 3, 20])
    // Not left open by the calls above
    expect(extentsOf(addToModel(createInsert('A')))).toEqual([0, 0, 3, 20])
  })

  it('collects the intersection curves of what is drawn', () => {
    addCycle()
    const insert = addToModel(createInsert('A'))
    const ends = () =>
      insert.subGetIntersectCurves().map(curve => {
        const { endPoint } = (curve as { line: AcGeLine3d }).line
        return [endPoint.x, endPoint.y]
      })
    const expected = [
      [1, 0],
      [3, 20],
      [2, 10]
    ]
    expect(ends()).toEqual(expected)
    expect(ends()).toEqual(expected)
  })

  it('snaps to what is drawn', () => {
    addCycle()
    const insert = addToModel(createInsert('A'))
    const expected = [
      [0, 0],
      [1, 0],
      [0, 20],
      [3, 20],
      [0, 10],
      [2, 10]
    ]
    expect(snap(insert, AcDbOsnapMode.EndPoint)).toEqual(expected)
    expect(snap(insert, AcDbOsnapMode.EndPoint)).toEqual(expected)
  })

  it('snaps to a line at the place where it is drawn', () => {
    const line = createLine(1)
    // Trying these in every order would take minutes.
    const inserts = Array.from({ length: 12 }, (_, i) =>
      createInsert('SELF', 100 * i, 50)
    )
    addBlock('SELF', ...inserts, line)
    const insert = addToModel(createInsert('SELF'))
    const expected = [
      [0, 0],
      [1, 0]
    ]
    const { objectId } = line

    expect(snap(insert, AcDbOsnapMode.EndPoint, objectId)).toEqual(expected)
    expect(snap(insert, AcDbOsnapMode.EndPoint, `${objectId}#1`)).toEqual([])
    expect(snap(insert, AcDbOsnapMode.EndPoint, objectId)).toEqual(expected)
  })

  it('leaves a block out behind references to other blocks', () => {
    // Leaving PART or the table must not make A look closed.
    addBlock('PART', createLine(1))
    addBlock('*T1', createLine(2))
    const line = createLine(3)
    addBlock(
      'A',
      createInsert('PART'),
      createInsert('A', 100, 0),
      new AcDbTable('*T1', 1, 1),
      createInsert('A', 200, 0),
      line
    )
    const insert = addToModel(createInsert('A'))
    const { EndPoint } = AcDbOsnapMode

    expect(draw(insert)).toBe('1 2 3')
    expect(extentsOf(insert)).toEqual([0, 0, 3, 0])
    expect(insert.subGetIntersectCurves()).toHaveLength(3)
    expect(snap(insert, EndPoint)).toHaveLength(6)
    expect(snap(insert, EndPoint, line.objectId)).toEqual([
      [0, 0],
      [3, 0]
    ])
    expect(snap(insert, EndPoint, `${line.objectId}#1`)).toEqual([])
  })

  describe('other entities that are drawn from a block', () => {
    const visit = (entity: AcDbEntity) => ({
      drawn: draw(entity),
      curves: entity.subGetIntersectCurves().length,
      snaps: snap(entity, AcDbOsnapMode.EndPoint).length
    })

    it('handles a dimension in its own block', () => {
      const inner = createDimension('*D1')
      addBlock('*D1', createLine(8), inner, createInsert('A'))
      addBlock('A', createLine(1), createDimension('*D1'))
      const dimension = addToModel(createDimension('*D1'))

      const expected = { drawn: '8 1', curves: 2, snaps: 4 }
      expect(visit(dimension)).toEqual(expected)
      expect(visit(dimension)).toEqual(expected)
      expect(extentsOf(dimension)).toEqual([0, 0, 8, 3])
      const { objectId } = inner
      expect(snap(dimension, AcDbOsnapMode.EndPoint, objectId)).toHaveLength(4)
      expect(draw(addToModel(createInsert('A')))).toBe('1 8')
    })

    it('handles a table in its own block', () => {
      addBlock('*T1', createLine(8), new AcDbTable('*T1', 1, 1))
      const table = addToModel(new AcDbTable('*T1', 1, 1))

      const expected = { drawn: '8', curves: 1, snaps: 2 }
      expect(visit(table)).toEqual(expected)
      expect(visit(table)).toEqual(expected)
      expect(extentsOf(table)).toEqual([0, 0, 8, 0])
    })

    it('handles a block that contains a table drawn from it', () => {
      addBlock('A', createLine(1), new AcDbTable('*T1', 1, 1))
      addBlock('*T1', createLine(8), createInsert('A'))

      expect(draw(addToModel(new AcDbTable('*T1', 1, 1)))).toBe('8 1')
      expect(draw(addToModel(createInsert('A')))).toBe('1 8')
      expect(draw(addToModel(new AcDbTable('*T1', 1, 1)))).toBe('8 1')
    })

    it('handles a leader in its arrowhead block', () => {
      const style = new AcDbDimStyleTableRecord()
      style.name = 'ARROW'
      style.dimldrblk = 'A'
      db.tables.dimStyleTable.add(style)
      const leader = new AcDbLeader()
      leader.appendVertex(new AcGePoint3d(0, 0, 0))
      leader.appendVertex(new AcGePoint3d(20, 0, 0))
      leader.dimensionStyle = 'ARROW'
      leader.hasArrowHead = true
      addBlock('A', createLine(1), leader)

      expect(draw(addToModel(createInsert('A')))).toBe('1 20')
    })

    it('handles a multileader in its content block', () => {
      const block = addBlock('A', createLine(1))
      const mleader = new AcDbMLeader()
      mleader.contentType = AcDbMLeaderContentType.BlockContent
      mleader.blockContent = {
        blockContentId: block.objectId,
        position: new AcGePoint3d(),
        scale: new AcGeVector3d(1, 1, 1),
        rotation: 0,
        transformationMatrix: []
      }
      block.appendEntity(mleader)

      expect(draw(addToModel(createInsert('A')))).toBe('1')
    })

    it('handles a multileader in its arrowhead block', () => {
      const arrowhead = addBlock('ARROW', createInsert('A'))
      const mleader = new AcDbMLeader()
      mleader.arrowheadId = arrowhead.objectId
      mleader.arrowheadSize = 1
      mleader.addLeaderLine(mleader.addLeader(), [
        new AcGePoint3d(),
        new AcGePoint3d(-20, 0, 0)
      ])
      addBlock('A', createLine(1), mleader)

      // The leader is shorter by the arrowhead, which is 1 wide. That is
      // measured while the arrowhead block is open for drawing.
      expect(draw(addToModel(createInsert('ARROW')))).toBe('1 -19')
    })

    it('handles a multileader whose content block contains it', () => {
      const block = addBlock('A', createLine(1))
      const mleader = new AcDbMLeader()
      mleader.contentType = AcDbMLeaderContentType.BlockContent
      mleader.contentBasePosition = new AcGePoint3d(20, 0, 0)
      mleader.blockContent = {
        blockContentId: block.objectId,
        position: new AcGePoint3d(20, 0, 0),
        scale: new AcGeVector3d(1, 1, 1),
        rotation: 0,
        transformationMatrix: []
      }
      mleader.addLeaderLine(mleader.addLeader(), [
        new AcGePoint3d(),
        new AcGePoint3d(-20, 0, 0)
      ])
      block.appendEntity(mleader)
      const insert = addToModel(createInsert('A'))

      expect(draw(insert)).toBe('1 -20')
      expect(draw(insert)).toBe('1 -20')
      const [minX, , maxX] = extentsOf(insert)
      expect([minX, maxX]).toEqual([-20, 20])
      expect(insert.subGetIntersectCurves()).toHaveLength(3)
      expect(snap(insert, AcDbOsnapMode.EndPoint)).toHaveLength(5)
    })

    it('handles a TCH door in its own block', () => {
      const door = new AcDbTchOpening()
      door.blockName = 'DOOR'
      door.center = new AcGePoint3d()
      addBlock('DOOR', createLine(1), door)
      const insert = addToModel(createInsert('DOOR'))

      expect(draw(insert)).toBe('1')
      expect(extentsOf(insert)).toEqual([0, 0, 1, 0])
    })
  })

  it('keeps ByBlock colors of references apart', () => {
    const line = createLine(1)
    line.color = new AcCmColor().setByBlock()
    addBlock('SELF', line, createInsert('SELF'))
    const renderer = createRenderer()
    for (const index of [1, 3, 1, 3]) {
      const insert = addToModel(createInsert('SELF'))
      insert.color = new AcCmColor()
      insert.color.colorIndex = index
      expect(draw(insert, renderer)).toBe('1')
    }
    expect(renderer.lines).toHaveBeenCalledTimes(2)
  })
})
