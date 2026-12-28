import { AcCmColor } from '@mlightcad/common'
import { AcGePoint3d, AcGeVector3d } from '@mlightcad/geometry-engine'
import { AcGiMTextData } from '@mlightcad/graphic-interface'

import {
  AcDbAlignedDimension,
  AcDbAttribute,
  AcDbAttributeDefinition,
  AcDbBlockReference,
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbEntity,
  AcDbFcf,
  AcDbLayerTableRecord,
  AcDbLine,
  AcDbMInsertBlock,
  AcDbMLeader,
  AcDbMLeaderContentType,
  AcDbMText,
  AcDbTable,
  AcDbTchMText,
  AcDbText
} from '../src'
import { acdbDrawWithByBlockColor } from '../src/misc/AcDbInlineByBlockColor'
import { AcDbRenderingCache } from '../src/misc/AcDbRenderingCache'

const RED = 1
const GREEN = 3
const BLUE = 5
const WHITE = 7

/** Contents that are red, then ByBlock. */
const TEXT = '\\C1;A\\C0;B'

/** What `\C0` stood for when a text was drawn, `undefined` for ACI 7. */
type Drawn = number | undefined

/** Renderer whose drawables keep the ByBlock color their text was drawn with. */
function createRenderer() {
  const createGroup = (content: Drawn[]): Record<string, unknown> => ({
    content,
    applyMatrix: jest.fn(),
    addChild: (child: { content: Drawn[] }) => content.push(...child.content),
    userData: {},
    fastDeepClone: () => createGroup([...content])
  })
  const draw = () => createGroup([])
  const renderer = {
    subEntityTraits: {} as { color: AcCmColor; byBlockColor?: AcCmColor },
    context: {},
    group: (children: { content: Drawn[] }[]) =>
      createGroup(children.flatMap(child => child.content)),
    lines: draw,
    lineSegments: draw,
    area: draw,
    mtext: (_data: AcGiMTextData) => {
      const color = renderer.subEntityTraits.byBlockColor
      return createGroup([color && indexOf(color)])
    }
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
  return color.isForeground
    ? WHITE
    : ([RED, GREEN, BLUE].find(index => aci(index).RGB === color.RGB) ??
        color.RGB)
}

function createDatabase() {
  const db = new AcDbDatabase()
  db.createDefaultData()
  for (const [name, color] of Object.entries({ GREEN, BLUE, WHITE })) {
    db.tables.layerTable.add(
      new AcDbLayerTableRecord({
        name,
        linetype: 'Continuous',
        lineWeight: -3,
        color: aci(color),
        standardFlags: 0,
        isOff: false,
        isPlottable: true
      })
    )
  }
  return db
}

function addBlock(db: AcDbDatabase, name: string, ...entities: AcDbEntity[]) {
  const block = new AcDbBlockTableRecord()
  block.name = name
  db.tables.blockTable.add(block)
  block.appendEntity(entities)
  return block
}

/** Sets a layer and, unless given, a color that is not ByBlock. */
function on<T extends AcDbEntity>(entity: T, layer = '0', color = aci(BLUE)) {
  entity.layer = layer
  entity.color = color
  return entity
}

function createMText(contents = TEXT) {
  const mtext = on(new AcDbMText())
  mtext.contents = contents
  return mtext
}

function createText(textString = TEXT) {
  const text = on(new AcDbText())
  text.textString = textString
  return text
}

function createInsert(name: string, layer = '0', color = new AcCmColor()) {
  return on(new AcDbBlockReference(name), layer, color)
}

function createAttribute(multiline = false) {
  const attribute = on(new AcDbAttribute())
  attribute.textString = multiline ? 'plain' : TEXT
  if (multiline) {
    attribute.mtext = createMText()
    attribute.isMTextAttribute = true
  }
  return attribute
}

function draw(entity: AcDbEntity, renderer = createRenderer()) {
  const drawable = entity.worldDraw(renderer as never) as unknown as {
    content: Drawn[]
  }
  return drawable.content
}

/** Draws `entity` in model space and returns what its texts were drawn with. */
function drawIn(db: AcDbDatabase, entity: AcDbEntity) {
  db.tables.blockTable.modelSpace.appendEntity(entity)
  return draw(entity)
}

function templates() {
  const cache = AcDbRenderingCache.instance as unknown as {
    _blocks: Map<string, unknown>
  }
  return [...cache._blocks.keys()]
}

describe('inline ByBlock color of text', () => {
  let db: AcDbDatabase

  /** Inserts block `name` in turn on these layers and returns the colors. */
  const drawOn = (name: string, ...layers: string[]) =>
    layers.map(layer => drawIn(db, createInsert(name, layer)))

  beforeEach(() => {
    AcDbRenderingCache.instance.clear()
    db = createDatabase()
  })

  const createConstant = () => {
    const definition = on(new AcDbAttributeDefinition())
    definition.textString = TEXT
    definition.isConst = true
    return definition
  }
  const createTolerance = (text = TEXT) => {
    const tolerance = on(new AcDbFcf())
    tolerance.text = text
    return tolerance
  }
  const createMLeader = () => {
    const mleader = on(new AcDbMLeader())
    mleader.contentType = AcDbMLeaderContentType.MTextContent
    mleader.mtextContent = {
      text: TEXT,
      anchorPoint: new AcGePoint3d()
    }
    return mleader
  }

  describe.each([
    ['MTEXT', () => createMText()],
    ['TEXT', () => createText()],
    ['constant ATTDEF', createConstant],
    ['TOLERANCE', () => createTolerance()],
    ['MULTILEADER', createMLeader]
  ])('in %s', (_name, create) => {
    it('is the color of the insert in a block', () => {
      addBlock(db, 'NOTE', create())
      expect(drawOn('NOTE', 'GREEN', 'BLUE', 'WHITE', 'GREEN')).toEqual([
        [GREEN],
        [BLUE],
        [WHITE],
        [GREEN]
      ])
      expect(drawIn(db, createInsert('NOTE', 'GREEN', aci(RED)))).toEqual([RED])
    })

    it('is left to the renderer outside blocks', () => {
      expect(drawIn(db, create())).toEqual([undefined])
      const renderer = createRenderer()
      addBlock(db, 'NOTE', create())
      const insert = createInsert('NOTE', 'GREEN')
      db.tables.blockTable.modelSpace.appendEntity(insert)
      expect(draw(insert, renderer)).toEqual([GREEN])
      expect(renderer.subEntityTraits.byBlockColor).toBeUndefined()
    })
  })

  it('is the color of the insert in Tianzheng multiline text', () => {
    const text = on(new AcDbTchMText())
    text.contents = TEXT
    addBlock(db, 'TCH', text)
    expect(drawOn('TCH', 'GREEN', 'BLUE', 'GREEN')).toEqual([
      [GREEN],
      [BLUE],
      [GREEN]
    ])
    expect(drawIn(db, createInsert('TCH', 'GREEN', aci(RED)))).toEqual([RED])
    const outside = on(new AcDbTchMText())
    outside.contents = TEXT
    expect(drawIn(db, outside)).toEqual([undefined])
  })

  it('is the color of the insert if the text itself is ByBlock', () => {
    const mtext = createMText()
    mtext.color = new AcCmColor().setByBlock()
    addBlock(db, 'NOTE', mtext)
    expect(drawOn('NOTE', 'GREEN', 'BLUE')).toEqual([[GREEN], [BLUE]])
  })

  it('is ACI 7, not white, for an insert that is ByBlock itself', () => {
    addBlock(db, 'NOTE', createMText())
    const insert = createInsert('NOTE', 'GREEN', new AcCmColor().setByBlock())
    expect(drawIn(db, insert)).toEqual([WHITE])
  })

  it('tells a white insert from an insert of color 7', () => {
    addBlock(db, 'NOTE', createMText())
    const white = new AcCmColor().setRGBValue(0xffffff)
    const drawn = [white, aci(WHITE), white].map(color =>
      drawIn(db, createInsert('NOTE', '0', color))
    )
    expect(drawn).toEqual([[0xffffff], [WHITE], [0xffffff]])
  })

  describe('in a nested block', () => {
    beforeEach(() => {
      addBlock(db, 'NOTE', createMText())
    })

    it('goes through ByBlock inserts and inserts on layer 0', () => {
      const byBlock = new AcCmColor().setByBlock()
      addBlock(db, 'SECOND', createInsert('NOTE', '0', byBlock))
      addBlock(db, 'THIRD', createInsert('SECOND'))
      addBlock(db, 'FOURTH', createInsert('THIRD', '0', byBlock))
      for (const name of ['SECOND', 'THIRD', 'FOURTH']) {
        expect(drawOn(name, 'GREEN', 'BLUE', 'GREEN')).toEqual([
          [GREEN],
          [BLUE],
          [GREEN]
        ])
      }
    })

    it('stops at an insert with a color of its own', () => {
      addBlock(
        db,
        'SHEET',
        createInsert('NOTE', '0', aci(RED)),
        createInsert('NOTE', 'BLUE'),
        createMText()
      )
      expect(drawOn('SHEET', 'GREEN', 'BLUE')).toEqual([
        [RED, BLUE, GREEN],
        [RED, BLUE, BLUE]
      ])
    })

    it('does not make the outer block depend on its insert needlessly', () => {
      addBlock(db, 'SHEET', createInsert('NOTE', '0', aci(RED)))
      drawOn('SHEET', 'GREEN')
      const count = templates().length
      drawOn('SHEET', 'BLUE')
      expect(templates()).toHaveLength(count)
    })
  })

  describe.each([
    ['single-line', false],
    ['multiline', true]
  ])('in a %s attribute', (_name, multiline) => {
    beforeEach(() => {
      addBlock(
        db,
        'PART',
        on(new AcDbLine(new AcGePoint3d(), new AcGePoint3d()))
      )
    })

    it('is the color of the insert', () => {
      const insert = createInsert('PART', 'GREEN')
      insert.appendAttributes(createAttribute(multiline))
      expect(drawIn(db, insert)).toEqual([GREEN])
      insert.color = aci(RED)
      expect(draw(insert)).toEqual([RED])
      // The attribute does not make a template of the block for each color.
      expect(templates()).toHaveLength(1)
    })

    it('follows the layer of the outer insert', () => {
      const insert = createInsert('PART')
      addBlock(db, 'SHEET', insert)
      insert.appendAttributes(createAttribute(multiline))
      expect(drawOn('SHEET', 'GREEN', 'BLUE')).toEqual([[GREEN], [BLUE]])
    })
  })

  it('is the color of the insert in every cell of a MINSERT', () => {
    addBlock(db, 'NOTE', createMText())
    const insert = on(new AcDbMInsertBlock('NOTE'), 'GREEN', new AcCmColor())
    insert.columns = 3
    insert.columnSpacing = 5
    insert.appendAttributes(createAttribute())
    expect(drawIn(db, insert)).toEqual([GREEN, GREEN, GREEN, GREEN])
  })

  it('is the color of the dimension in its block', () => {
    addBlock(db, '*D1', createMText())
    const create = (layer: string) => {
      const dimension = on(
        new AcDbAlignedDimension(
          new AcGePoint3d(),
          new AcGePoint3d(1, 0, 0),
          new AcGePoint3d(0, 1, 0)
        ),
        layer,
        new AcCmColor()
      )
      dimension.dimBlockId = '*D1'
      return dimension
    }
    expect(drawIn(db, create('GREEN'))).toEqual([GREEN])
    expect(drawIn(db, create('BLUE'))).toEqual([BLUE])
  })

  describe.each([
    ['its anonymous block', true],
    ['its cells', false]
  ])('in a table drawn from %s', (_name, hasBlock) => {
    const create = (layer: string, color = new AcCmColor()) => {
      const table = on(new AcDbTable('*T1', 1, 1), layer, color)
      if (!hasBlock) table.setTextString(0, 0, TEXT)
      return table
    }

    beforeEach(() => {
      if (hasBlock) addBlock(db, '*T1', createMText())
    })

    it('is the color of the table', () => {
      expect(drawIn(db, create('GREEN'))).toEqual([GREEN])
      expect(drawIn(db, create('GREEN', aci(RED)))).toEqual([RED])
      expect(drawIn(db, createMText())).toEqual([undefined])
    })

    it('follows the layer of an insert around the table', () => {
      addBlock(db, 'SHEET', create('0'))
      expect(drawOn('SHEET', 'GREEN', 'BLUE')).toEqual([[GREEN], [BLUE]])
    })
  })

  it('is the content color in the block content of a multileader', () => {
    const definition = on(new AcDbAttributeDefinition())
    definition.textString = TEXT
    const block = addBlock(db, 'TAG', createMText(), definition)
    const create = (contentColor?: AcCmColor) => {
      const mleader = on(new AcDbMLeader(), '0', new AcCmColor())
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
      return mleader
    }
    addBlock(db, 'COLORED', create(aci(RED)))
    addBlock(db, 'PLAIN', create())
    expect(drawOn('COLORED', 'GREEN', 'BLUE')).toEqual([
      [RED, RED],
      [RED, RED]
    ])
    expect(drawOn('PLAIN', 'GREEN', 'BLUE')).toEqual([
      [GREEN, GREEN],
      [BLUE, BLUE]
    ])
  })

  it.each([true, false])(
    'follows the layer of ByLayer multileader block content (body text: %s)',
    bodyText => {
      const definition = on(new AcDbAttributeDefinition())
      definition.textString = TEXT
      const byBlock = createMText('plain')
      byBlock.color = new AcCmColor().setByBlock()
      const block = addBlock(
        db,
        'TAG',
        ...(bodyText ? [createMText(), byBlock] : []),
        definition
      )
      const create = (layer: string) => {
        const mleader = on(new AcDbMLeader(), layer, aci(RED))
        mleader.arrowheadId = '_NONE'
        mleader.contentType = AcDbMLeaderContentType.BlockContent
        mleader.blockContent = {
          blockContentId: block.objectId,
          position: new AcGePoint3d(10, 0, 0),
          scale: new AcGeVector3d(1, 1, 1),
          rotation: 0,
          color: new AcCmColor(),
          transformationMatrix: []
        }
        return mleader
      }
      const expected = (color: number) =>
        bodyText ? [color, undefined, color] : [color]

      expect(drawIn(db, create('GREEN'))).toEqual(expected(GREEN))
      expect(drawIn(db, create('BLUE'))).toEqual(expected(BLUE))

      addBlock(db, 'SHEET', create('0'))
      expect(drawOn('SHEET', 'GREEN', 'BLUE', 'GREEN')).toEqual([
        expected(GREEN),
        expected(BLUE),
        expected(GREEN)
      ])

      if (bodyText) {
        const renderer = createRenderer()
        const bases: (number | undefined)[] = []
        const original = renderer.mtext
        renderer.mtext = data => {
          if (data.text === 'plain') {
            const color = renderer.subEntityTraits.color
            bases.push(indexOf(color))
          }
          return original(data)
        }
        AcDbRenderingCache.instance.clear()
        const insert = createInsert('SHEET', 'BLUE')
        db.tables.blockTable.modelSpace.appendEntity(insert)
        draw(insert, renderer)
        expect(bases).toEqual([BLUE])
      }
    }
  )

  it.each([
    ['\\C0;A', 2],
    ['{\\C1;A{\\C0B}}', 2],
    ['\\C00;A', 2],
    ['A', 1],
    ['\\C1;A\\C10;B\\C01;C', 1],
    ['\\C256;A', 1],
    ['\\c0;A', 1],
    ['C0;A', 1]
  ])('needs templates per color for %s: %i', (contents, count) => {
    addBlock(db, 'NOTE', createMText(contents))
    drawOn('NOTE', 'GREEN', 'BLUE', 'GREEN', 'BLUE')
    expect(templates()).toHaveLength(count)
  })

  it('is not given to text without such a code', () => {
    addBlock(db, 'NOTE', createMText('A'))
    expect(drawOn('NOTE', 'GREEN')).toEqual([[undefined]])
  })

  it('does not split the templates of a tolerance without such a code', () => {
    addBlock(db, 'NOTE', createTolerance('A'))
    expect(drawOn('NOTE', 'GREEN', 'BLUE')).toEqual([[undefined], [undefined]])
    expect(templates()).toHaveLength(1)
  })

  it('does not split the templates of a table without such a code', () => {
    const table = on(new AcDbTable('*T1', 1, 1), '0', new AcCmColor())
    table.setTextString(0, 0, 'A')
    addBlock(db, 'SHEET', table)
    expect(drawOn('SHEET', 'GREEN', 'BLUE')).toEqual([[undefined], [undefined]])
    expect(templates()).toHaveLength(1)
  })

  it('returns to that of the outer text after a nested one', () => {
    const renderer = createRenderer()
    const drawWith = (index: number, content: () => void) =>
      acdbDrawWithByBlockColor(renderer as never, aci(index), true, content)
    drawWith(GREEN, () => {
      drawWith(RED, () => undefined)
      expect(indexOf(renderer.subEntityTraits.byBlockColor!)).toBe(GREEN)
    })
  })

  it('does not draw such blocks before their inserts are known', async () => {
    const note = addBlock(db, 'NOTE', createMText())
    const plain = addBlock(db, 'PLAIN', createMText('A'))
    await AcDbRenderingCache.instance.prebuildAll(createRenderer() as never, [
      note,
      plain
    ])
    expect(templates()).toHaveLength(1)
    expect(templates()[0]).toMatch(/^PLAIN/)
  })

  it('is restored when drawing fails', () => {
    const broken = (text: AcDbText | AcDbMText) => {
      jest.spyOn(text, 'subWorldDraw').mockImplementation(() => {
        throw new Error('broken')
      })
      return text
    }
    addBlock(db, 'NOTE', broken(createMText()))
    addBlock(db, '*T1', broken(createMText()))
    addBlock(db, 'PART', on(new AcDbLine(new AcGePoint3d(), new AcGePoint3d())))
    const tagged = createInsert('PART', 'GREEN')
    tagged.appendAttributes(broken(createAttribute()) as AcDbAttribute)
    const table = on(new AcDbTable('*T1', 1, 1), 'GREEN')

    for (const entity of [createInsert('NOTE', 'GREEN'), tagged, table]) {
      db.tables.blockTable.modelSpace.appendEntity(entity)
      const renderer = createRenderer()
      expect(() => draw(entity, renderer)).toThrow('broken')
      expect(renderer.subEntityTraits.byBlockColor).toBeUndefined()
    }
  })
})
