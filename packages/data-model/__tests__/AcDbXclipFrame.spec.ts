import { AcCmColor, AcCmTransparency } from '@mlightcad/common'
import { AcGePolyline2d } from '@mlightcad/geometry-engine'
import {
  AcGiContext,
  AcGiLineWeight,
  AcGiSubEntityTraits
} from '@mlightcad/graphic-interface'

import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import {
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbLayerTableRecord
} from '../src/database'
import { acdbDxfInHeader } from '../src/dxf/AcDbDxfHeaderReader'
import {
  AcDbBlockReference,
  AcDbEntity,
  AcDbHatch,
  AcDbLine,
  AcDbMInsertBlock
} from '../src/entity'
import {
  acdbBuildSpatialClipUserData,
  AcDbRenderingCache,
  acdbSetBlockReferenceSpatialFilter
} from '../src/misc'
import { acdbGetXclipFrame } from '../src/misc/AcDbSpatialFilterUtil'
import { AcDbDictionary } from '../src/object/AcDbDictionary'
import { AcDbDictionaryVar } from '../src/object/AcDbDictionaryVar'

const RED = 0xff0000
const GREEN = 0x00ff00
const BLUE = 0x0000ff

const createDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  const layers: [string, number, string][] = [
    ['OUTER', RED, 'DASHED'],
    ['CONTENT', GREEN, 'HIDDEN']
  ]
  layers.forEach(([name, rgb, linetype]) =>
    db.tables.layerTable.add(
      new AcDbLayerTableRecord({
        name,
        linetype,
        lineWeight: AcGiLineWeight.LineWeight030,
        color: new AcCmColor().setRGBValue(rgb),
        standardFlags: 0,
        isOff: false,
        isPlottable: true
      })
    )
  )
  return db
}

const addBlock = (db: AcDbDatabase, name: string, ...content: AcDbEntity[]) => {
  const block = new AcDbBlockTableRecord()
  block.name = name
  db.tables.blockTable.add(block)
  block.appendEntity(content)
}

/** The content of the block, unlike the INSERT in every property. */
const createContent = () => {
  const line = new AcDbLine({ x: 0, y: 0, z: 0 }, { x: 5, y: 5, z: 0 })
  line.layer = 'CONTENT'
  line.color = new AcCmColor().setRGBValue(BLUE)
  line.lineType = 'CENTER'
  line.linetypeScale = 7
  line.lineWeight = AcGiLineWeight.LineWeight100
  line.transparency = new AcCmTransparency(100)
  line.thickness = 3
  return line
}

const clip = (insert: AcDbBlockReference) =>
  acdbSetBlockReferenceSpatialFilter(insert, {
    vertices: [
      { x: 0, y: 0 },
      { x: 2, y: 2 }
    ]
  })

/** Draws and returns the traits of every line; a frame has 5 points. */
const draw = (entity: AcDbEntity, isPlotGeneration?: boolean) => {
  const drawn: (AcGiSubEntityTraits & { isFrame: boolean })[] = []
  const createGroup = (): Record<string, unknown> => ({
    applyMatrix: jest.fn(),
    addChild: jest.fn(),
    userData: {},
    fastDeepClone: () => createGroup()
  })
  const renderer = {
    subEntityTraits: {} as AcGiSubEntityTraits,
    context: new AcGiContext({ isPlotGeneration }),
    group: createGroup,
    lines: (points: unknown[]) => {
      const traits = renderer.subEntityTraits
      drawn.push({
        ...traits,
        color: traits.color.clone(),
        isFrame: points.length === 5
      })
      return createGroup()
    },
    area: () => createGroup()
  }
  entity.worldDraw(renderer as never)
  return {
    traits: renderer.subEntityTraits,
    frames: drawn.filter(line => line.isFrame),
    content: drawn.filter(line => !line.isFrame)
  }
}

const createClippedInsert = (db: AcDbDatabase) => {
  addBlock(db, 'B', createContent())
  const insert = new AcDbBlockReference('B')
  db.tables.blockTable.modelSpace.appendEntity(insert)
  clip(insert)
  return insert
}

const createNestedClippedInsert = (db: AcDbDatabase) => {
  addBlock(db, 'B', createContent())
  const inner = new AcDbBlockReference('B')
  addBlock(db, 'OUTER_BLOCK', inner)
  clip(inner)
  const outer = new AcDbBlockReference('OUTER_BLOCK')
  db.tables.blockTable.modelSpace.appendEntity(outer)
  return outer
}

type CachedNode = {
  children: CachedNode[]
  points?: unknown[]
  applyMatrix: () => void
  addChild: (child: CachedNode) => void
  userData: Record<string, unknown>
  fastDeepClone: () => CachedNode
}

/** Draws with a cloneable scene graph so nested frames survive cache hits. */
const drawCached = (entity: AcDbEntity, isPlotGeneration?: boolean) => {
  const createNode = (points?: unknown[]): CachedNode => {
    const node: CachedNode = {
      children: [],
      points,
      applyMatrix: () => undefined,
      addChild: child => {
        node.children.push(child)
      },
      userData: {},
      fastDeepClone: () => {
        const clone = createNode(points)
        clone.userData = { ...node.userData }
        clone.children = node.children.map(child => child.fastDeepClone())
        return clone
      }
    }
    return node
  }
  const countFrames = (node: CachedNode): number =>
    (node.points?.length === 5 ? 1 : 0) +
    node.children.reduce((sum, child) => sum + countFrames(child), 0)
  const renderer = {
    subEntityTraits: {} as AcGiSubEntityTraits,
    context: new AcGiContext({ isPlotGeneration }),
    group: (children: CachedNode[] = []) => {
      const group = createNode()
      group.children = children
      return group
    },
    lines: (points: unknown[]) => createNode(points)
  }
  const drawn = entity.worldDraw(renderer as never) as unknown as CachedNode
  return { frames: countFrames(drawn) }
}

const setHeader = (db: AcDbDatabase, body: string) =>
  acdbDxfInHeader(AcDbDxfFiler.fromString(`${body}0\nENDSEC\n`), db)

const setVariable = (db: AcDbDatabase, value: string) => {
  const variable = new AcDbDictionaryVar()
  variable.value = value
  const variables = new AcDbDictionary(db)
  variables.setAt('XCLIPFRAME', variable)
  db.objects.dictionary.setAt('AcDbVariableDictionary', variables)
}

describe('XCLIP frame', () => {
  beforeEach(() => AcDbRenderingCache.instance.clear())

  describe('properties', () => {
    it('are those of the INSERT and not of the content drawn before', () => {
      const db = createDb()
      const insert = createClippedInsert(db)
      insert.layer = 'OUTER'
      insert.color = new AcCmColor().setRGBValue(GREEN)
      insert.lineType = 'PHANTOM'
      insert.linetypeScale = 2
      insert.lineWeight = AcGiLineWeight.LineWeight050
      insert.transparency = new AcCmTransparency(200)

      const { frames, content } = draw(insert)
      expect(frames).toHaveLength(1)
      const [frame] = frames
      expect(frame.layer).toBe('OUTER')
      expect(frame.color.RGB).toBe(GREEN)
      expect(frame.isColorByLayer).toBe(false)
      expect(frame.lineType.name).toBe('PHANTOM')
      expect(frame.lineTypeScale).toBe(2)
      expect(frame.lineWeight).toBe(AcGiLineWeight.LineWeight050)
      expect(frame.transparency.alpha).toBe(200)
      expect(frame.thickness).toBe(0)
      expect(frame.fillType).toMatchObject({ solidFill: false })

      expect(content).toHaveLength(1)
      expect(content[0].lineType.name).toBe('CENTER')
      expect(content[0].thickness).toBe(3)
    })

    it('follow the layer of a ByLayer INSERT', () => {
      const insert = createClippedInsert(createDb())
      insert.layer = 'OUTER'
      insert.color = new AcCmColor().setByLayer()
      insert.lineType = 'ByLayer'
      insert.lineWeight = AcGiLineWeight.ByLayer

      const [frame] = draw(insert).frames
      expect(frame.layer).toBe('OUTER')
      expect(frame.color.RGB).toBe(RED)
      expect(frame.isColorByLayer).toBe(true)
      expect(frame.lineType).toMatchObject({ type: 'ByLayer', name: 'DASHED' })
      expect(frame.lineWeight).toBe(AcGiLineWeight.ByLayer)
    })

    it('of a ByBlock INSERT inside a block come from the outer one', () => {
      const db = createDb()
      addBlock(db, 'B', createContent())
      const inner = new AcDbBlockReference('B')
      inner.layer = '0'
      inner.color = new AcCmColor().setByBlock()
      inner.lineType = 'ByBlock'
      inner.lineWeight = AcGiLineWeight.ByBlock
      addBlock(db, 'OUTER_BLOCK', inner)
      clip(inner)
      const outer = new AcDbBlockReference('OUTER_BLOCK')
      outer.layer = 'OUTER'
      outer.color = new AcCmColor().setRGBValue(GREEN)
      outer.lineType = 'PHANTOM'
      outer.lineWeight = AcGiLineWeight.LineWeight050
      db.tables.blockTable.modelSpace.appendEntity(outer)

      const [frame] = draw(outer).frames
      expect(frame.layer).toBe('0')
      expect(frame.color.RGB).toBe(GREEN)
      expect(frame.lineType.name).toBe('PHANTOM')
      expect(frame.lineWeight).toBe(AcGiLineWeight.LineWeight050)
    })

    it('are the same for the frame of a MINSERT', () => {
      const db = createDb()
      addBlock(db, 'B', createContent())
      const insert = new AcDbMInsertBlock('B', 2, 2, 10, 10)
      insert.layer = 'OUTER'
      insert.lineType = 'PHANTOM'
      db.tables.blockTable.modelSpace.appendEntity(insert)
      clip(insert)

      const { frames } = draw(insert)
      expect(frames).toHaveLength(1)
      expect(frames[0].layer).toBe('OUTER')
      expect(frames[0].lineType.name).toBe('PHANTOM')
    })
  })

  describe('XCLIPFRAME', () => {
    // AutoCAD writes 290/0 into R2004 and R2007 files when the value is 2
    it.each([
      ['no variable', '', undefined, 2],
      ['R2010 header, 0', '9\n$XCLIPFRAME\n280\n0\n', undefined, 0],
      ['R2010 header, 1', '9\n$XCLIPFRAME\n280\n1\n', undefined, 1],
      ['R2010 header, 2', '9\n$XCLIPFRAME\n280\n2\n', undefined, 2],
      [
        'R2010 header before the dictionary',
        '9\n$XCLIPFRAME\n280\n1\n',
        '0',
        1
      ],
      ['R2004 header, 0', '9\n$XCLIPFRAME\n290\n0\n', undefined, 0],
      ['R2004 header, 1', '9\n$XCLIPFRAME\n290\n1\n', undefined, 1],
      [
        'dictionary before the R2004 header',
        '9\n$XCLIPFRAME\n290\n0\n',
        '2',
        2
      ],
      ['dictionary, 0', '', '0', 0],
      ['dictionary, 1', '', '1', 1],
      ['invalid header', '9\n$XCLIPFRAME\n280\n3\n', undefined, 2],
      ['invalid dictionary value', '', 'on', 2],
      ['empty dictionary value', '', '', 2]
    ])('%s', (_name, header, variable, expected) => {
      const db = createDb()
      setHeader(db, header)
      if (variable !== undefined) setVariable(db, variable)
      expect(acdbGetXclipFrame(db)).toBe(expected)
    })

    it.each([
      [0, 0, 0],
      [1, 1, 1],
      [2, 1, 0]
    ])('%i: %i frame(s) on screen, %i in a plot', (value, screen, plot) => {
      const db = createDb()
      const insert = createClippedInsert(db)
      setHeader(db, `9\n$XCLIPFRAME\n280\n${value}\n`)

      expect(draw(insert).frames).toHaveLength(screen)
      expect(acdbBuildSpatialClipUserData(insert)).toMatchObject({
        displayBoundary: screen === 1
      })
      AcDbRenderingCache.instance.clear()
      const plotted = draw(insert, true)
      expect(plotted.frames).toHaveLength(plot)
      // Without the frame the content is still drawn and clipped.
      expect(plotted.content).toHaveLength(1)
      expect(
        acdbBuildSpatialClipUserData(
          insert,
          new AcGiContext({ isPlotGeneration: true })
        )
      ).toMatchObject({
        displayBoundary: plot === 1
      })
    })

    it('is read again when the INSERT is redrawn', () => {
      const db = createDb()
      const insert = createClippedInsert(db)
      expect(draw(insert).frames).toHaveLength(1)
      setHeader(db, '9\n$XCLIPFRAME\n280\n0\n')
      expect(draw(insert).frames).toHaveLength(0)
    })

    it('is read again for a nested INSERT without clearing the cache', () => {
      const db = createDb()
      const outer = createNestedClippedInsert(db)
      expect(drawCached(outer).frames).toBe(1)
      setHeader(db, '9\n$XCLIPFRAME\n280\n0\n')
      expect(drawCached(outer).frames).toBe(0)
    })

    it('does not reuse a nested screen frame when plotting', () => {
      const db = createDb()
      const outer = createNestedClippedInsert(db)
      setHeader(db, '9\n$XCLIPFRAME\n280\n2\n')
      expect(drawCached(outer).frames).toBe(1)
      expect(drawCached(outer, true).frames).toBe(0)
      expect(drawCached(outer).frames).toBe(1)
    })
  })

  it('does not leave hatch fill on the frame', () => {
    const db = createDb()
    acdbHostApplicationServices().workingDatabase = db
    const hatch = new AcDbHatch()
    hatch.patternName = 'SOLID'
    hatch.add(
      new AcGePolyline2d(
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 }
        ],
        true
      )
    )
    addBlock(db, 'B', createContent(), hatch)
    const insert = new AcDbBlockReference('B')
    db.tables.blockTable.modelSpace.appendEntity(insert)
    clip(insert)

    const [frame] = draw(insert).frames
    expect(frame.fillType).toMatchObject({ solidFill: false })
  })
})
