import { AcCmColor } from '@mlightcad/common'
import {
  AcGePoint3d,
  AcGePoint3dLike,
  AcGeVector3d
} from '@mlightcad/geometry-engine'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import {
  AcDbAlignedDimension,
  AcDbAttribute,
  AcDbAttributeDefinition,
  AcDbBlockReference,
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbDimStyleTableRecord,
  AcDbEntity,
  AcDbLayerTableRecord,
  AcDbLeader,
  AcDbLine,
  AcDbMInsertBlock,
  AcDbMLeader,
  AcDbMLeaderContentType,
  AcDbMLeaderStyle,
  AcDbTable
} from '../src'
import { AcDbRenderingCache } from '../src/misc/AcDbRenderingCache'

const RED = 1
const GREEN = 3
const BLUE = 5
const WHITE = 7

interface Drawn {
  color: number | undefined
  lineType: string
  lineWeight: number
}

/** Renderer whose drawables keep the traits that they were drawn with. */
function createRenderer() {
  const createGroup = (content: Drawn[]): Record<string, unknown> => ({
    content,
    applyMatrix: jest.fn(),
    addChild: (child: { content: Drawn[] }) => content.push(...child.content),
    userData: {},
    fastDeepClone: () => createGroup([...content])
  })
  const draw = () => {
    const { color, lineType, lineWeight } = renderer.subEntityTraits
    const line: Drawn = {
      color: color.isForeground ? WHITE : indexOf(color),
      lineType: lineType.name,
      lineWeight
    }
    return createGroup([line])
  }
  const renderer = {
    subEntityTraits: {} as {
      color: AcCmColor
      lineType: { name: string }
      lineWeight: number
    },
    context: {},
    group: (children: { content: Drawn[] }[]) =>
      createGroup(children.flatMap(child => child.content)),
    lines: (_points: AcGePoint3dLike[]) => draw(),
    lineSegments: draw,
    area: draw,
    mtext: draw
  }
  return renderer
}

function aci(index: number) {
  const color = new AcCmColor()
  color.colorIndex = index
  return color
}

/** ByBlock colors are passed on as RGB, so compare what is displayed. */
function indexOf(color: AcCmColor) {
  return [RED, GREEN, BLUE].find(index => aci(index).RGB === color.RGB)
}

const byBlock = () => new AcCmColor().setByBlock()

function addLayer(
  db: AcDbDatabase,
  name: string,
  color: number,
  linetype: string,
  lineWeight: AcGiLineWeight
) {
  db.tables.layerTable.add(
    new AcDbLayerTableRecord({
      name,
      linetype,
      lineWeight,
      color: aci(color),
      standardFlags: 0,
      isOff: false,
      isPlottable: true
    })
  )
}

function createDatabase() {
  const db = new AcDbDatabase()
  db.createDefaultData()
  addLayer(db, 'GREEN', GREEN, 'DASHED', AcGiLineWeight.LineWeight050)
  addLayer(db, 'GREEN2', GREEN, 'DASHED', AcGiLineWeight.LineWeight050)
  addLayer(db, 'BLUE', BLUE, 'HIDDEN', AcGiLineWeight.LineWeight030)
  return db
}

function addBlock(db: AcDbDatabase, name: string, ...entities: AcDbEntity[]) {
  const block = new AcDbBlockTableRecord()
  block.name = name
  db.tables.blockTable.add(block)
  block.appendEntity(entities)
  return block
}

/** A line on layer 0 with every property ByBlock, unless given. */
function createLine(color = byBlock(), lineStyle = 'ByBlock') {
  const line = new AcDbLine(new AcGePoint3d(), new AcGePoint3d(1, 0, 0))
  line.layer = '0'
  line.color = color
  line.lineType = lineStyle
  line.lineWeight =
    lineStyle === 'ByBlock'
      ? AcGiLineWeight.ByBlock
      : AcGiLineWeight.LineWeight013
  return line
}

function setByLayer<T extends AcDbEntity>(entity: T, layer: string) {
  entity.layer = layer
  entity.color = new AcCmColor()
  entity.lineType = 'ByLayer'
  entity.lineWeight = AcGiLineWeight.ByLayer
  return entity
}

function createInsert(name: string, layer = '0', color?: AcCmColor) {
  const insert = setByLayer(new AcDbBlockReference(name), layer)
  if (color) insert.color = color
  return insert
}

/** Draws `entity` in model space and returns the traits of its content. */
function drawIn(db: AcDbDatabase, entity: AcDbEntity) {
  db.tables.blockTable.modelSpace.appendEntity(entity)
  return contentOf(entity)
}

function contentOf(entity: AcDbEntity) {
  const renderer = createRenderer()
  const drawable = entity.worldDraw(renderer as never) as unknown as {
    content: Drawn[]
  }
  return drawable.content
}

const colorsOf = (drawn: Drawn[]) => drawn.map(line => line.color)

function templateCount() {
  const cache = AcDbRenderingCache.instance as unknown as {
    _blocks: Map<string, unknown>
  }
  return cache._blocks.size
}

describe('ByBlock content of a reference on layer 0 inside a block', () => {
  let db: AcDbDatabase

  beforeEach(() => {
    AcDbRenderingCache.instance.clear()
    db = createDatabase()
    addBlock(db, 'INNER', createLine())
    addBlock(db, 'OUTER', createInsert('INNER'))
  })

  it('takes color, linetype and lineweight of the outer reference layer', () => {
    expect(drawIn(db, createInsert('OUTER', 'GREEN'))).toEqual([
      {
        color: GREEN,
        lineType: 'DASHED',
        lineWeight: AcGiLineWeight.LineWeight050
      }
    ])
  })

  it('keeps references on different layers apart', () => {
    const layers = ['GREEN', 'BLUE', '0', 'GREEN']
    const colors = layers.map(layer =>
      colorsOf(drawIn(db, createInsert('OUTER', layer)))
    )
    expect(colors).toEqual([[GREEN], [BLUE], [WHITE], [GREEN]])
  })

  it('goes through any number of references on layer 0', () => {
    addBlock(db, 'THIRD', createInsert('OUTER'))
    addBlock(db, 'FOURTH', createInsert('THIRD'))
    expect(colorsOf(drawIn(db, createInsert('FOURTH', 'GREEN')))).toEqual([
      GREEN
    ])
    expect(colorsOf(drawIn(db, createInsert('FOURTH', 'BLUE')))).toEqual([BLUE])
    // OUTER was already drawn for BLUE, so this one is built from a template.
    addBlock(db, 'OTHER', createInsert('OUTER'))
    expect(colorsOf(drawIn(db, createInsert('OTHER', 'BLUE')))).toEqual([BLUE])
    expect(colorsOf(drawIn(db, createInsert('OTHER', 'GREEN')))).toEqual([
      GREEN
    ])
  })

  it('stops at the first reference that is on another layer', () => {
    addBlock(db, 'THIRD', createInsert('OUTER', 'BLUE'))
    expect(colorsOf(drawIn(db, createInsert('THIRD', 'GREEN')))).toEqual([BLUE])
  })

  it('uses the layer of the outer reference, not its color', () => {
    const outer = createInsert('OUTER', 'GREEN', aci(RED))
    expect(colorsOf(drawIn(db, outer))).toEqual([GREEN])
  })

  it('keeps an explicit color of a reference between them', () => {
    addBlock(db, 'EXPLICIT', createInsert('INNER', '0', aci(RED)))
    expect(colorsOf(drawIn(db, createInsert('EXPLICIT', 'GREEN')))).toEqual([
      RED
    ])
    // The layer still passes through a reference with a color of its own.
    addBlock(db, 'THIRD', createInsert('OUTER', '0', aci(RED)))
    expect(colorsOf(drawIn(db, createInsert('THIRD', 'GREEN')))).toEqual([
      GREEN
    ])
    expect(colorsOf(drawIn(db, createInsert('THIRD', 'BLUE')))).toEqual([BLUE])
  })

  it('does not change ByLayer content, which the viewer recolors', () => {
    addBlock(db, 'BYLAYER', createLine(new AcCmColor()))
    addBlock(db, 'NESTED', createInsert('BYLAYER'))
    expect(colorsOf(drawIn(db, createInsert('NESTED', 'GREEN')))).toEqual([
      WHITE
    ])
  })

  it('resolves linetype and lineweight without ByBlock color', () => {
    addBlock(db, 'STYLE', createLine(aci(RED)))
    addBlock(db, 'NESTED', createInsert('STYLE'))
    expect(drawIn(db, createInsert('NESTED', 'GREEN'))).toEqual([
      {
        color: RED,
        lineType: 'DASHED',
        lineWeight: AcGiLineWeight.LineWeight050
      }
    ])
    expect(drawIn(db, createInsert('NESTED', 'BLUE'))).toEqual([
      {
        color: RED,
        lineType: 'HIDDEN',
        lineWeight: AcGiLineWeight.LineWeight030
      }
    ])
  })

  it.each(['linetype', 'lineweight'] as const)(
    'follows the layer when only the %s of the reference is ByLayer',
    property => {
      addBlock(db, 'STYLE', createLine(aci(RED)))
      const nested = createInsert('STYLE', '0', aci(RED))
      if (property === 'linetype') {
        nested.lineWeight = AcGiLineWeight.LineWeight100
      } else {
        nested.lineType = 'CENTER'
      }
      addBlock(db, 'NESTED', nested)
      const [green] = drawIn(db, createInsert('NESTED', 'GREEN'))
      const [blue] = drawIn(db, createInsert('NESTED', 'BLUE'))
      const byLayer = (line: Drawn) =>
        property === 'linetype' ? line.lineType : line.lineWeight
      expect([green, blue].map(byLayer)).toEqual(
        property === 'linetype'
          ? ['DASHED', 'HIDDEN']
          : [AcGiLineWeight.LineWeight050, AcGiLineWeight.LineWeight030]
      )
    }
  )

  it('draws every cell of a nested and of an outer MINSERT', () => {
    const array = (name: string, layer: string) => {
      const insert = setByLayer(new AcDbMInsertBlock(name), layer)
      insert.columns = 2
      insert.columnSpacing = 5
      return insert
    }
    addBlock(db, 'ARRAY', array('INNER', '0'))
    expect(colorsOf(drawIn(db, array('ARRAY', 'GREEN')))).toEqual([
      GREEN,
      GREEN,
      GREEN,
      GREEN
    ])
    expect(colorsOf(drawIn(db, createInsert('ARRAY', 'BLUE')))).toEqual([
      BLUE,
      BLUE
    ])
  })

  it('applies to ByBlock attributes of the nested reference', () => {
    addBlock(db, 'PLAIN', createLine(aci(RED), 'CENTER'))
    const nested = createInsert('PLAIN')
    const attribute = new AcDbAttribute()
    attribute.layer = '0'
    attribute.color = byBlock()
    attribute.textString = 'A'
    addBlock(db, 'TAGGED', nested)
    nested.appendAttributes(attribute)

    expect(colorsOf(drawIn(db, createInsert('TAGGED', 'GREEN')))).toEqual([
      RED,
      GREEN
    ])
    expect(colorsOf(drawIn(db, createInsert('TAGGED', 'BLUE')))).toEqual([
      RED,
      BLUE
    ])
  })

  it('applies to dimensions inside a block and references inside them', () => {
    addBlock(db, '*D1', createLine(), createInsert('INNER'))
    const dimension = setByLayer(
      new AcDbAlignedDimension(
        new AcGePoint3d(),
        new AcGePoint3d(1, 0, 0),
        new AcGePoint3d(0, 1, 0)
      ),
      '0'
    )
    dimension.dimBlockId = '*D1'
    addBlock(db, 'DIMENSIONED', dimension)
    expect(colorsOf(drawIn(db, createInsert('DIMENSIONED', 'GREEN')))).toEqual([
      GREEN,
      GREEN
    ])
    expect(colorsOf(drawIn(db, createInsert('DIMENSIONED', 'BLUE')))).toEqual([
      BLUE,
      BLUE
    ])

    const direct = dimension.clone()
    direct.layer = 'GREEN'
    expect(colorsOf(drawIn(db, direct))).toEqual([GREEN, GREEN])
  })

  /** Adds block NOTED with a leader on layer 0, and block ARROW as its arrow. */
  function addLeader(...arrow: AcDbEntity[]) {
    const leader = setByLayer(new AcDbLeader(), '0')
    leader.appendVertex(new AcGePoint3d())
    leader.appendVertex(new AcGePoint3d(10, 0, 0))
    leader.hasArrowHead = true
    addBlock(db, 'ARROW', ...arrow)
    jest
      .spyOn(leader as never, 'resolveArrowHeadBlock')
      .mockReturnValue(db.tables.blockTable.getAt('ARROW') as never)
    addBlock(db, 'NOTED', leader)
    return leader
  }

  it('applies to the arrowhead block of a leader inside a block', () => {
    addLeader(createInsert('INNER'), createLine())
    const arrow = (layer: string) =>
      colorsOf(drawIn(db, createInsert('NOTED', layer))).slice(-2)
    expect(arrow('GREEN')).toEqual([GREEN, GREEN])
    expect(arrow('BLUE')).toEqual([BLUE, BLUE])
  })

  it.each(['color', 'lineType', 'lineWeight'] as const)(
    'follows the layer when only the %s of a leader is ByLayer',
    property => {
      const leader = addLeader(createLine())
      if (property !== 'color') leader.color = aci(RED)
      if (property !== 'lineType') leader.lineType = 'CENTER'
      if (property !== 'lineWeight') {
        leader.lineWeight = AcGiLineWeight.LineWeight100
      }
      const arrow = (layer: string) =>
        drawIn(db, createInsert('NOTED', layer)).at(-1)![property]
      expect([arrow('GREEN'), arrow('BLUE')]).toEqual(
        {
          color: [GREEN, BLUE],
          lineType: ['DASHED', 'HIDDEN'],
          lineWeight: [
            AcGiLineWeight.LineWeight050,
            AcGiLineWeight.LineWeight030
          ]
        }[property]
      )
    }
  )

  it.each([
    ['DIMCLRD', { dimclrd: 256, dimlwd: 100 }, [GREEN, 100], [BLUE, 100]],
    ['DIMLWD', { dimclrd: RED, dimlwd: -1 }, [RED, 50], [RED, 30]],
    ['neither', { dimclrd: RED, dimlwd: 100 }, [RED, 100], [RED, 100]]
  ])(
    'follows the layer when %s of a leader is ByLayer',
    (name, style, green, blue) => {
      db.tables.dimStyleTable.add(
        new AcDbDimStyleTableRecord({ name: 'S', ...style })
      )
      const leader = addLeader(createLine())
      leader.dimensionStyle = 'S'
      leader.color = aci(BLUE)
      leader.lineType = 'CENTER'
      leader.lineWeight = AcGiLineWeight.LineWeight013
      const arrow = (layer: string) => {
        const line = drawIn(db, createInsert('NOTED', layer)).at(-1)!
        return [line.color, line.lineWeight]
      }
      expect([arrow('GREEN'), arrow('BLUE')]).toEqual([green, blue])
      // One template for the arrow and one for NOTED if nothing is ByLayer.
      if (name === 'neither') expect(templateCount()).toBe(2)
    }
  )

  it('applies to the arrowhead and block content of a multileader', () => {
    const create = () => {
      const mleader = setByLayer(new AcDbMLeader(), '0')
      mleader.addLeaderLine(mleader.addLeader(), [
        new AcGePoint3d(),
        new AcGePoint3d(10, 0, 0)
      ])
      mleader.arrowheadId = db.tables.blockTable.getAt('INNER')!.objectId
      return mleader
    }
    const arrow = create()
    const content = create()
    content.arrowheadId = '_NONE'
    content.contentType = AcDbMLeaderContentType.BlockContent
    content.blockContent = {
      blockContentId: db.tables.blockTable.getAt('INNER')!.objectId,
      position: new AcGePoint3d(10, 0, 0),
      scale: new AcGeVector3d(1, 1, 1),
      rotation: 0,
      transformationMatrix: []
    }
    addBlock(db, 'ARROW', arrow)
    addBlock(db, 'CONTENT', content)
    for (const name of ['ARROW', 'CONTENT']) {
      // The leader line itself is ByLayer and keeps the color of layer 0.
      const green = colorsOf(drawIn(db, createInsert(name, 'GREEN')))
      const blue = colorsOf(drawIn(db, createInsert(name, 'BLUE')))
      expect([...green].sort()).toEqual([GREEN, WHITE])
      expect([...blue].sort()).toEqual([BLUE, WHITE])
    }
  })

  describe('tag number in the block content of a multileader', () => {
    const LAYERS = ['GREEN', 'BLUE', '0', 'GREEN']

    function addTag(body: AcCmColor, contentColor?: AcCmColor) {
      const definition = new AcDbAttributeDefinition()
      definition.layer = '0'
      definition.color = new AcCmColor()
      definition.textString = '7'
      const block = addBlock(db, 'TAG', createLine(body, 'CENTER'), definition)
      const mleader = setByLayer(new AcDbMLeader(), '0')
      mleader.arrowheadId = '_NONE'
      mleader.contentType = AcDbMLeaderContentType.BlockContent
      mleader.blockContent = {
        blockContentId: block.objectId,
        position: new AcGePoint3d(10, 0, 0),
        scale: new AcGeVector3d(1, 1, 1),
        rotation: 0,
        color: contentColor,
        transformationMatrix: []
      }
      addBlock(db, 'TAGGED', mleader)
      return mleader
    }

    const numbersOn = (layers: string[]) =>
      layers.map(layer =>
        colorsOf(drawIn(db, createInsert('TAGGED', layer))).at(-1)
      )

    it.each([
      ['ByLayer', () => new AcCmColor()],
      ['explicitly colored', () => aci(RED)],
      ['ByBlock', byBlock]
    ])('takes the color of the layer when the body is %s', (_name, body) => {
      addTag(body())
      expect(numbersOn(LAYERS)).toEqual([GREEN, BLUE, WHITE, GREEN])
    })

    it('does not depend on the layer when the content has a color', () => {
      addTag(new AcCmColor(), aci(RED))
      expect(numbersOn(LAYERS)).toEqual([RED, RED, RED, RED])
      expect(templateCount()).toBe(1)
    })

    it('does not depend on the layer when the style has a color', () => {
      const style = new AcDbMLeaderStyle()
      style.blockColor = aci(RED)
      db.objects.mleaderStyle.setAt('RED', style)
      addTag(new AcCmColor()).mleaderStyleId = style.objectId
      expect(numbersOn(LAYERS)).toEqual([RED, RED, RED, RED])
      expect(templateCount()).toBe(1)
    })
  })

  it.each([
    ['ByBlock content', () => [createLine()]],
    ['nested references', () => [createInsert('INNER')]]
  ])('applies to tables with %s', (_name, createContent) => {
    addBlock(db, '*T1', ...createContent())
    const createTable = (layer: string) =>
      setByLayer(new AcDbTable('*T1', 1, 1), layer)
    expect(colorsOf(drawIn(db, createTable('GREEN')))).toEqual([GREEN])
    // The layer of the table must not reach what is drawn after it.
    expect(colorsOf(drawIn(db, createInsert('INNER')))).toEqual([WHITE])

    addBlock(db, 'SHEET', createTable('0'))
    expect(colorsOf(drawIn(db, createInsert('SHEET', 'GREEN')))).toEqual([
      GREEN
    ])
    expect(colorsOf(drawIn(db, createInsert('SHEET', 'BLUE')))).toEqual([BLUE])
  })

  it('works the same when the inner block was drawn before', () => {
    addBlock(db, 'COLORED', createLine(byBlock(), 'CENTER'))
    addBlock(db, 'STYLED', createLine(aci(RED)))
    const layers = ['GREEN', 'BLUE']
    for (const name of ['COLORED', 'STYLED']) {
      const color = name === 'STYLED' ? aci(RED) : undefined
      const direct = layers.map(layer =>
        drawIn(db, createInsert(name, layer, color))
      )
      addBlock(db, `IN_${name}`, createInsert(name, '0', color))
      const nested = layers.map(layer =>
        drawIn(db, createInsert(`IN_${name}`, layer))
      )
      expect(nested).toEqual(direct)
      expect(nested[0]).not.toEqual(nested[1])
    }
  })

  it('follows the layer color when the inner template is found by line style', () => {
    const create = (layer: string) => {
      const insert = createInsert('INNER', layer)
      insert.lineType = 'CENTER'
      insert.lineWeight = AcGiLineWeight.LineWeight100
      return insert
    }
    for (const layer of ['GREEN', 'BLUE']) drawIn(db, create(layer))
    addBlock(db, 'NESTED', create('0'))
    expect(colorsOf(drawIn(db, createInsert('NESTED', 'GREEN')))).toEqual([
      GREEN
    ])
    expect(colorsOf(drawIn(db, createInsert('NESTED', 'BLUE')))).toEqual([BLUE])
  })

  it('keeps layer 0 when the block is drawn without a reference', () => {
    const layer = db.tables.layerTable.getAt('0')!
    layer.linetype = 'HIDDEN'
    layer.lineWeight = AcGiLineWeight.LineWeight030
    const drawn = AcDbRenderingCache.instance.draw(
      createRenderer() as never,
      db.tables.blockTable.getAt('OUTER')!,
      aci(RED)
    ) as unknown as { content: Drawn[] }
    expect(drawn.content).toEqual([
      {
        color: WHITE,
        lineType: 'HIDDEN',
        lineWeight: AcGiLineWeight.LineWeight030
      }
    ])
  })

  it('shares templates between references that differ in color only', () => {
    drawIn(db, createInsert('OUTER', 'GREEN'))
    const count = templateCount()
    drawIn(db, createInsert('OUTER', 'GREEN', aci(RED)))
    expect(templateCount()).toBe(count)

    // With a ByBlock line next to the nested reference the color matters.
    addBlock(db, 'BOTH', createInsert('INNER'), createLine(byBlock(), 'CENTER'))
    const both = [undefined, aci(RED), aci(BLUE), aci(RED)].map(color =>
      colorsOf(drawIn(db, createInsert('BOTH', 'GREEN', color)))
    )
    expect(both).toEqual([
      [GREEN, GREEN],
      [GREEN, RED],
      [GREEN, BLUE],
      [GREEN, RED]
    ])
    expect(templateCount()).toBe(count + 3)
  })

  it.each([
    ['nothing else', []],
    ['the color', [createLine(byBlock(), 'CENTER')]],
    ['the line style', [createLine(aci(RED))]]
  ])(
    'reuses a template that depends on the layer and %s',
    (_name, lines: AcDbEntity[]) => {
      addBlock(db, 'BOTH', createInsert('INNER'), ...lines)
      const insert = createInsert('BOTH', 'GREEN', aci(RED))
      const drawn = drawIn(db, insert)
      const renderer = createRenderer()
      const group = jest.spyOn(renderer, 'group')
      const again = insert.worldDraw(renderer as never) as unknown as {
        content: Drawn[]
      }
      expect(again.content).toEqual(drawn)
      expect(group).not.toHaveBeenCalled()
    }
  )

  it('does not mistake a reference for a layer with the same properties', () => {
    const like = createInsert('INNER', '0', aci(GREEN))
    like.lineType = 'DASHED'
    like.lineWeight = AcGiLineWeight.LineWeight050
    drawIn(db, like)
    const other = createInsert('INNER', 'GREEN', aci(RED))
    expect(colorsOf(drawIn(db, other))).toEqual([RED])
  })

  it('keeps layers apart that differ in one property only', () => {
    const looks: [number, string, AcGiLineWeight][] = [
      [GREEN, 'DASHED', AcGiLineWeight.LineWeight050],
      [BLUE, 'DASHED', AcGiLineWeight.LineWeight050],
      [GREEN, 'HIDDEN', AcGiLineWeight.LineWeight050],
      [GREEN, 'DASHED', AcGiLineWeight.LineWeight030]
    ]
    const inserts = looks.map(([color, linetype, lineWeight], index) => {
      addLayer(db, `L${index}`, color, linetype, lineWeight)
      const outer = createInsert('OUTER', `L${index}`, aci(RED))
      outer.lineType = 'CENTER'
      outer.lineWeight = AcGiLineWeight.LineWeight100
      return outer
    })
    expect(inserts.map(insert => drawIn(db, insert)[0])).toEqual(
      looks.map(([color, lineType, lineWeight]) => ({
        color,
        lineType,
        lineWeight
      }))
    )

    // All four templates are found again.
    const renderer = createRenderer()
    const group = jest.spyOn(renderer, 'group')
    inserts.forEach(insert => insert.worldDraw(renderer as never))
    expect(group).not.toHaveBeenCalled()
  })

  it('separates templates by the color of the layer, not by its name', () => {
    const insert = createInsert('OUTER', 'GREEN')
    drawIn(db, insert)
    const count = templateCount()
    drawIn(db, createInsert('OUTER', 'GREEN2'))
    expect(templateCount()).toBe(count)

    // A regen that did not clear the cache must not bring the old color back.
    db.tables.layerTable.getAt('GREEN')!.color = aci(BLUE)
    expect(colorsOf(contentOf(insert))).toEqual([BLUE])
  })

  it('keeps one template for blocks that do not depend on the layer', () => {
    addBlock(db, 'PLAIN', createLine(new AcCmColor(), 'CENTER'))
    addBlock(db, 'COLORED', createLine(byBlock(), 'CENTER'))
    const styled = createInsert('INNER', '0', aci(RED))
    styled.lineType = 'CENTER'
    styled.lineWeight = AcGiLineWeight.LineWeight100
    const tagged = createInsert('PLAIN')
    addBlock(db, '*T1', createLine(aci(RED), 'CENTER'))
    addBlock(
      db,
      'INDEPENDENT',
      tagged,
      setByLayer(new AcDbTable('*T1', 1, 1), '0'),
      createInsert('INNER', 'GREEN'),
      createInsert('COLORED', '0', aci(RED)),
      styled
    )
    const attribute = new AcDbAttribute()
    attribute.layer = '0'
    attribute.color = aci(RED)
    attribute.textString = 'A'
    tagged.appendAttributes(attribute)
    drawIn(db, createInsert('INDEPENDENT', 'GREEN'))
    const count = templateCount()
    drawIn(db, createInsert('INDEPENDENT', 'BLUE'))
    drawIn(db, createInsert('INDEPENDENT', '0'))
    expect(templateCount()).toBe(count)
  })

  it('does not store a template when the layer is not known', async () => {
    const renderer = createRenderer()
    const cache = AcDbRenderingCache.instance
    const outer = db.tables.blockTable.getAt('OUTER')!
    await cache.prebuildAll(renderer as never, [outer])
    const keys = [
      ...(cache as unknown as { _blocks: Map<string, unknown> })._blocks.keys()
    ]
    expect(keys.filter(key => key.startsWith('OUTER'))).toEqual([])
    expect(colorsOf(drawIn(db, createInsert('OUTER', 'GREEN')))).toEqual([
      GREEN
    ])
  })

  it('forgets the layer when drawing a block fails', () => {
    const broken = createLine()
    jest.spyOn(broken, 'subWorldDraw').mockImplementation(() => {
      throw new Error('broken')
    })
    addBlock(db, 'BROKEN', broken)
    const insert = createInsert('BROKEN', 'GREEN')
    db.tables.blockTable.modelSpace.appendEntity(insert)
    expect(() => contentOf(insert)).toThrow('broken')
    expect(colorsOf(drawIn(db, createInsert('INNER')))).toEqual([WHITE])
  })
})
