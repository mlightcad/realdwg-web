import { AcCmColor, AcCmColorMethod } from '@mlightcad/common'
import { AcGePoint3d, AcGeVector3d } from '@mlightcad/geometry-engine'
import {
  AcGiLineWeight,
  AcGiSubEntityTraits,
  DEFAULT_ACGI_CONTEXT
} from '@mlightcad/graphic-interface'

import { acdbHostApplicationServices, AcDbDxfFiler } from '../src/base'
import {
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbLinetypeTableRecord
} from '../src/database'
import {
  AcDbAttributeDefinition,
  AcDbCircle,
  AcDbLine,
  AcDbMLeader,
  AcDbMLeaderContentType,
  AcDbTextHorizontalMode
} from '../src/entity'
import {
  AcDbOsnapMode,
  AcDbRenderingCache,
  acdbDecodeMLeaderStyleRawColor
} from '../src/misc'
import { AcDbMLeaderObjectContextData, AcDbMLeaderStyle } from '../src/object'

const createWorkingDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

const createRenderer = () => {
  const renderer = {
    context: DEFAULT_ACGI_CONTEXT,
    subEntityTraits: {
      color: new AcCmColor(),
      lineType: {
        type: 'UserSpecified',
        name: 'CONTINUOUS',
        standardFlag: 0,
        description: '',
        totalPatternLength: 0
      },
      lineTypeScale: 1,
      lineWeight: undefined,
      fillType: undefined,
      transparency: undefined,
      thickness: 0,
      layer: '0',
      drawOrder: 0
    },
    lines: jest.fn((points: unknown[]) => {
      return { kind: 'lines', points }
    }),
    group: jest.fn((entities: unknown[]) => ({ kind: 'group', entities })),
    point: jest.fn(),
    circularArc: jest.fn(),
    ellipticalArc: jest.fn(),
    lineSegments: jest.fn(),
    area: jest.fn(),
    mtext: jest.fn(),
    image: jest.fn(),
    setFontMapping: jest.fn()
  }
  return renderer
}

const createSimpleLeader = (db: AcDbDatabase) => {
  const mleader = new AcDbMLeader()
  const leaderIndex = mleader.addLeader()
  mleader.addLeaderLine(leaderIndex, [
    new AcGePoint3d(0, 0, 0),
    new AcGePoint3d(5, 0, 0)
  ])
  db.tables.blockTable.modelSpace.appendEntity(mleader)
  return mleader
}

describe('AcDbMLeader arrowhead rendering', () => {
  it('ensures database default mleader style exists when appending a new MLEADER', () => {
    const db = createWorkingDb()
    db.cmleaderstyle = 'AUTO_MLEADER_STYLE'

    const mleader = createSimpleLeader(db)
    const style = db.objects.mleaderStyle.getAt('AUTO_MLEADER_STYLE')

    expect(style).toBeDefined()
    expect(mleader.mleaderStyleId).toBe(style?.objectId)
    expect(style?.maxLeaderSegmentsPoints).toBe(2)
    expect(style?.leaderLineColor.isByBlock).toBe(true)
    expect(style?.textColor.isByBlock).toBe(true)
    expect(style?.blockColor.isByBlock).toBe(true)
    expect(style?.alignSpace).toBe(4)
    expect(style?.breakSize).toBe(3.75)
    expect(style?.enableBlockRotation).toBe(true)
    expect(style?.unknown1).toBe(2)
    expect(style?.unknown2).toBe(false)
  })

  it('uses CMLEADERSTYLE as default style for newly appended MLeader entities', () => {
    const db = createWorkingDb()
    const baseStyle = new AcDbMLeaderStyle()
    db.objects.mleaderStyle.setAt('BASE', baseStyle)
    const activeStyle = new AcDbMLeaderStyle()
    db.objects.mleaderStyle.setAt('ACTIVE', activeStyle)
    db.cmleaderstyle = 'ACTIVE'

    const mleader = createSimpleLeader(db)
    expect(mleader.mleaderStyleId).toBe(activeStyle.objectId)
  })

  it('renders closed-filled arrows when style arrowhead id is default 0', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)

    const style = new AcDbMLeaderStyle()
    style.arrowheadId = '0'
    db.objects.mleaderStyle.setAt(style.objectId, style)
    mleader.mleaderStyleId = style.objectId

    const renderer = createRenderer()
    mleader.worldDraw(renderer as never)

    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.area).toHaveBeenCalledTimes(1)
  })

  it('renders arrowhead from referenced block record handle', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)

    const arrowBlock = new AcDbBlockTableRecord()
    arrowBlock.name = 'ARROW_BLOCK'
    db.tables.blockTable.add(arrowBlock)
    mleader.arrowheadId = arrowBlock.objectId

    const renderer = createRenderer()
    const cacheResult = { kind: 'arrow-block' }
    const drawSpy = jest
      .spyOn(AcDbRenderingCache.instance, 'draw')
      .mockReturnValue(cacheResult as never)

    mleader.worldDraw(renderer as never)

    expect(drawSpy).toHaveBeenCalledTimes(1)
    expect(drawSpy.mock.calls[0][1]).toBe(arrowBlock)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.area).not.toHaveBeenCalled()

    drawSpy.mockRestore()
  })

  it('trims leader line start when block arrow occupies the tip area', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)

    const arrowBlock = new AcDbBlockTableRecord()
    arrowBlock.name = 'TRIM_ARROW_BLOCK'
    arrowBlock.origin = new AcGePoint3d(0, 0, 0)
    arrowBlock.appendEntity(
      new AcDbLine(new AcGePoint3d(-0.5, 0, 0), new AcGePoint3d(0.5, 0, 0))
    )
    db.tables.blockTable.add(arrowBlock)
    mleader.arrowheadId = arrowBlock.objectId

    const renderer = createRenderer()
    const drawSpy = jest
      .spyOn(AcDbRenderingCache.instance, 'draw')
      .mockReturnValue({ kind: 'arrow-block' } as never)

    mleader.worldDraw(renderer as never)

    const linePoints = renderer.lines.mock.calls[0][0] as AcGePoint3d[]
    expect(linePoints[0].x).toBeCloseTo(2)
    expect(linePoints[0].y).toBeCloseTo(0)
    expect(linePoints[1].x).toBeCloseTo(5)
    expect(drawSpy).toHaveBeenCalledTimes(1)

    drawSpy.mockRestore()
  })

  it('does not render arrows when arrowhead type resolves to _NONE', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)
    mleader.arrowheadId = '_NONE'

    const renderer = createRenderer()
    mleader.worldDraw(renderer as never)

    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.area).not.toHaveBeenCalled()
  })

  it('prefers explicit entity text ACI color over style when override bit is clear', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)
    mleader.contents = 'yellow non-standard line'
    mleader.textLocation = new AcGePoint3d(5, 2, 0)
    mleader.contentType = AcDbMLeaderContentType.MTextContent

    // Real AutoCAD files (e.g. mleader-sytle.dxf) write ACI text color in
    // CONTEXT_DATA / common section while leaving the text-color override bit
    // unset in propertyOverrideFlag (0x44400).
    mleader.textColor = acdbDecodeMLeaderStyleRawColor(-1023410174) // ACI 2
    mleader.propertyOverrideFlag = 279552

    const style = new AcDbMLeaderStyle()
    style.textColor = new AcCmColor().setByBlock()
    db.objects.mleaderStyle.setAt(style.objectId, style)
    mleader.mleaderStyleId = style.objectId

    const renderer = createRenderer()
    let mtextRgb = -1
    renderer.mtext.mockImplementation(() => {
      mtextRgb = renderer.context.resolveSubEntityTraitsRgb(
        renderer.subEntityTraits as unknown as AcGiSubEntityTraits
      )
      return { kind: 'mtext' }
    })

    mleader.worldDraw(renderer as never)

    // ACI 2 = yellow
    expect(mtextRgb).toBe(0xffff00)
  })

  it('applies style leader/text color when entity raw color is unresolved ByBlock', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)
    mleader.contents = 'Color by style'
    mleader.textLocation = new AcGePoint3d(5, 2, 0)

    // Simulate DXF payload that writes entity raw color fields as ByBlock.
    mleader.leaderLineColor = new AcCmColor().setByBlock()
    mleader.textColor = new AcCmColor().setByBlock()

    const style = new AcDbMLeaderStyle()
    style.leaderLineColor = new AcCmColor(AcCmColorMethod.ByColor, 0xff0000)
    style.textColor = new AcCmColor(AcCmColorMethod.ByColor, 0x00aa00)
    db.objects.mleaderStyle.setAt(style.objectId, style)
    mleader.mleaderStyleId = style.objectId

    const renderer = createRenderer()
    const lineRgbLog: number[] = []
    let mtextRgb = -1
    renderer.lines.mockImplementation((points: unknown[]) => {
      lineRgbLog.push(
        renderer.context.resolveSubEntityTraitsRgb(
          renderer.subEntityTraits as unknown as AcGiSubEntityTraits
        )
      )
      return { kind: 'lines', points }
    })
    renderer.mtext.mockImplementation(() => {
      mtextRgb = renderer.context.resolveSubEntityTraitsRgb(
        renderer.subEntityTraits as unknown as AcGiSubEntityTraits
      )
      return { kind: 'mtext' }
    })

    mleader.worldDraw(renderer as never)

    expect(lineRgbLog[0]).toBe(0xff0000)
    expect(mtextRgb).toBe(0x00aa00)
  })

  it('records ByLayer provenance for the style colors it paints', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)
    mleader.contents = 'Color by style'
    mleader.textLocation = new AcGePoint3d(5, 2, 0)
    mleader.color = new AcCmColor().setByLayer()
    mleader.leaderLineColor = new AcCmColor().setByBlock()
    mleader.textColor = new AcCmColor().setByLayer()

    const style = new AcDbMLeaderStyle()
    style.leaderLineColor = new AcCmColor(AcCmColorMethod.ByColor, 0xff0000)
    style.textColor = new AcCmColor().setByLayer()
    db.objects.mleaderStyle.setAt(style.objectId, style)
    mleader.mleaderStyleId = style.objectId

    const renderer = createRenderer()
    const traits = renderer.subEntityTraits as unknown as AcGiSubEntityTraits
    const lineProvenance: unknown[] = []
    let mtextProvenance: unknown
    renderer.lines.mockImplementation((points: unknown[]) => {
      lineProvenance.push(traits.isColorByLayer)
      return { kind: 'lines', points }
    })
    renderer.mtext.mockImplementation(() => {
      mtextProvenance = traits.isColorByLayer
      return { kind: 'mtext' }
    })

    mleader.worldDraw(renderer as never)

    // An explicit style color on a ByLayer MULTILEADER must not stay bound
    // to the layer, or renderers repaint it with the layer color.
    expect(lineProvenance[0]).toBe(false)
    expect(mtextProvenance).toBe(true)
    expect(traits.isColorByLayer).toBe(true)
  })

  it('paints ByLayer leader lines with the layer swatch, not white fallback', () => {
    const db = createWorkingDb()
    const layer = db.tables.layerTable.getAt('0')!
    const layerColor = new AcCmColor()
    layerColor.colorIndex = 3 // green
    layer.color = layerColor

    const mleader = createSimpleLeader(db)
    mleader.color = new AcCmColor().setByLayer()
    // Real DWG payload: component color ByLayer + override bit set, style ByBlock.
    mleader.leaderLineColor = new AcCmColor().setByLayer()
    mleader.propertyOverrideFlag = 1 << 1
    mleader.textLocation = new AcGePoint3d(5, 2, 0)

    const style = new AcDbMLeaderStyle()
    style.leaderLineColor = new AcCmColor().setByBlock()
    db.objects.mleaderStyle.setAt(style.objectId, style)
    mleader.mleaderStyleId = style.objectId

    const renderer = createRenderer()
    const traits = renderer.subEntityTraits as unknown as AcGiSubEntityTraits
    const lineRgbLog: number[] = []
    const lineProvenance: unknown[] = []
    renderer.lines.mockImplementation((points: unknown[]) => {
      lineRgbLog.push(
        renderer.context.resolveSubEntityTraitsRgb(
          traits as unknown as AcGiSubEntityTraits
        )
      )
      lineProvenance.push(traits.isColorByLayer)
      return { kind: 'lines', points }
    })

    mleader.worldDraw(renderer as never)

    // ACI 3 = green. An unresolved ByLayer AcCmColor would fall back to white.
    expect(lineRgbLog[0]).toBe(0x00ff00)
    expect(lineProvenance[0]).toBe(true)
  })

  it('forwards the delay flag to nested MText rendering', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)
    mleader.contents = 'Delayed text'
    mleader.textLocation = new AcGePoint3d(5, 2, 0)

    const renderer = createRenderer()
    mleader.worldDraw(renderer as never, true)

    expect(renderer.mtext).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Delayed text' }),
      expect.anything(),
      true
    )
  })

  it('applies style leader linetype id and lineweight to rendered leader line', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)

    const customLinetype = new AcDbLinetypeTableRecord({
      name: 'ML_TEST_DASHED',
      standardFlag: 0,
      description: 'test',
      totalPatternLength: 0.6,
      pattern: [
        { elementLength: 0.3, elementTypeFlag: 0 },
        { elementLength: -0.3, elementTypeFlag: 0 }
      ]
    })
    db.tables.linetypeTable.add(customLinetype)

    const style = new AcDbMLeaderStyle()
    style.leaderLineTypeId = customLinetype.objectId
    style.leaderLineWeight = AcGiLineWeight.LineWeight040
    db.objects.mleaderStyle.setAt(style.objectId, style)
    mleader.mleaderStyleId = style.objectId

    const renderer = createRenderer()
    let lineTypeName = ''
    let lineWeight: AcGiLineWeight | undefined
    renderer.lines.mockImplementation((points: unknown[]) => {
      lineTypeName = renderer.subEntityTraits.lineType.name
      lineWeight = renderer.subEntityTraits.lineWeight
      return { kind: 'lines', points }
    })

    mleader.worldDraw(renderer as never)

    expect(lineTypeName).toBe('ML_TEST_DASHED')
    expect(lineWeight).toBe(AcGiLineWeight.LineWeight040)
  })

  it('uses style dogleg settings when entity has no dogleg override', () => {
    const db = createWorkingDb()
    const mleader = new AcDbMLeader()
    const leaderIndex = mleader.addLeader({
      lastLeaderLinePoint: new AcGePoint3d(5, 0, 0),
      lastLeaderLinePointSet: true
    })
    mleader.addLeaderLine(leaderIndex, [
      new AcGePoint3d(0, 0, 0),
      new AcGePoint3d(5, 0, 0)
    ])
    db.tables.blockTable.modelSpace.appendEntity(mleader)

    const style = new AcDbMLeaderStyle()
    style.doglegEnabled = true
    style.doglegLength = 3
    db.objects.mleaderStyle.setAt(style.objectId, style)
    mleader.mleaderStyleId = style.objectId

    const renderer = createRenderer()
    mleader.worldDraw(renderer as never)

    expect(renderer.lines).toHaveBeenCalledTimes(2)
  })

  it('computes osnap points on leader lines and content insertion', () => {
    const mleader = new AcDbMLeader()
    mleader.contentBasePosition = new AcGePoint3d(10, 5, 0)
    const leaderIndex = mleader.addLeader({
      lastLeaderLinePoint: new AcGePoint3d(5, 0, 0),
      lastLeaderLinePointSet: true
    })
    mleader.addLeaderLine(leaderIndex, [
      new AcGePoint3d(0, 0, 0),
      new AcGePoint3d(5, 0, 0)
    ])

    const endPoints: AcGePoint3d[] = []
    mleader.subGetOsnapPoints(
      AcDbOsnapMode.EndPoint,
      new AcGePoint3d(),
      new AcGePoint3d(),
      endPoints
    )
    expect(endPoints.length).toBeGreaterThanOrEqual(2)

    const insertionSnaps: AcGePoint3d[] = []
    mleader.subGetOsnapPoints(
      AcDbOsnapMode.Insertion,
      new AcGePoint3d(),
      new AcGePoint3d(),
      insertionSnaps
    )
    expect(insertionSnaps).toHaveLength(1)
    expect(insertionSnaps[0]).toMatchObject({ x: 10, y: 5, z: 0 })

    const midPoints: AcGePoint3d[] = []
    mleader.subGetOsnapPoints(
      AcDbOsnapMode.MidPoint,
      new AcGePoint3d(2, 1, 0),
      new AcGePoint3d(),
      midPoints
    )
    expect(midPoints).toHaveLength(1)
    expect(midPoints[0]).toMatchObject({ x: 2.5, y: 0, z: 0 })

    const nearestPoints: AcGePoint3d[] = []
    mleader.subGetOsnapPoints(
      AcDbOsnapMode.Nearest,
      new AcGePoint3d(2, 1, 0),
      new AcGePoint3d(),
      nearestPoints
    )
    expect(nearestPoints).toHaveLength(1)
    expect(nearestPoints[0]).toMatchObject({ x: 2, y: 0, z: 0 })

    const perpendicularPoints: AcGePoint3d[] = []
    mleader.subGetOsnapPoints(
      AcDbOsnapMode.Perpendicular,
      new AcGePoint3d(2, 1, 0),
      new AcGePoint3d(),
      perpendicularPoints
    )
    expect(perpendicularPoints).toHaveLength(1)
    expect(perpendicularPoints[0]).toMatchObject({ x: 2, y: 0, z: 0 })
  })
})

describe('AcDbMLeader geometricExtents', () => {
  it('returns geometricExtents and updates when leader vertices change', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)

    const before = mleader.geometricExtents
    expect(before.isEmpty()).toBe(false)
    expect(before.min.x).toBeCloseTo(0)
    expect(before.max.x).toBeCloseTo(5)

    mleader.addLeaderLine(0, [
      new AcGePoint3d(5, 0, 0),
      new AcGePoint3d(5, 12, 0)
    ])

    const after = mleader.geometricExtents
    expect(after.max.y).toBeCloseTo(12)
    expect(after.max.y).toBeGreaterThan(before.max.y)
  })
})

describe('AcDbMLeader dxfInFields CONTEXT_DATA', () => {
  it('parses native CONTEXT_DATA leaders and MText like dxf-json', () => {
    const db = createWorkingDb()
    const mleader = new AcDbMLeader()
    db.tables.blockTable.modelSpace.appendEntity(mleader)

    const dxf = [
      '0',
      'MULTILEADER',
      '5',
      '168',
      '330',
      '1F',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbMLeader',
      '270',
      '2',
      '300',
      'CONTEXT_DATA{',
      '40',
      '1.0',
      '10',
      '314.11285266458',
      '20',
      '159.24939045629',
      '30',
      '0.0',
      '41',
      '4.0',
      '290',
      '1',
      '304',
      'yellow non-standard line',
      '11',
      '0.0',
      '21',
      '0.0',
      '31',
      '1.0',
      '12',
      '326.9709699906373',
      '22',
      '161.2821326118152',
      '32',
      '0.0',
      '170',
      '1',
      '302',
      'LEADER{',
      '290',
      '1',
      '10',
      '306.11285266458',
      '20',
      '159.24939045629',
      '30',
      '0.0',
      '11',
      '1.0',
      '21',
      '0.0',
      '31',
      '0.0',
      '40',
      '8.0',
      '304',
      'LEADER_LINE{',
      '10',
      '291.78857540927',
      '20',
      '137.91536050157',
      '30',
      '0.0',
      '305',
      '}',
      '303',
      '}',
      '301',
      '}',
      '172',
      '2',
      '291',
      '1',
      '41',
      '8.0',
      '0',
      'ENDSEC'
    ].join('\n')

    const filer = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(filer.readItem()?.value).toBe('MULTILEADER')
    mleader.dxfIn(filer)

    expect(mleader.version).toBe(2)
    expect(mleader.contentType).toBe(AcDbMLeaderContentType.MTextContent)
    expect(mleader.hasMText).toBe(true)
    expect(mleader.textHeight).toBe(4)
    expect(mleader.contentBasePosition).toMatchObject({
      x: 314.11285266458,
      y: 159.24939045629,
      z: 0
    })
    expect(mleader.mtextContent?.text).toBe('yellow non-standard line')
    expect(mleader.mtextContent?.anchorPoint).toMatchObject({
      x: 326.9709699906373,
      y: 161.2821326118152,
      z: 0
    })
    expect(mleader.numberOfLeaders).toBe(1)
    expect(mleader.leaders[0].lastLeaderLinePoint).toMatchObject({
      x: 306.11285266458,
      y: 159.24939045629,
      z: 0
    })
    expect(mleader.leaders[0].doglegLength).toBe(8)
    expect(mleader.leaders[0].leaderLines).toHaveLength(1)
    expect(mleader.leaders[0].leaderLines[0].vertices[0]).toMatchObject({
      x: 291.78857540927,
      y: 137.91536050157,
      z: 0
    })
    expect(mleader.doglegEnabled).toBe(true)
    expect(mleader.doglegLength).toBe(8)
  })

  it('prefers CONTEXT_DATA arrowhead size over unscaled entity group 42', () => {
    // Native MULTILEADER stores arrowhead size twice: scaled in CONTEXT_DATA
    // (group 140) and unscaled at entity level (group 42). Group 42 must not
    // overwrite the context value (see mlightcad/realdwg-web#235).
    const db = createWorkingDb()
    const groups = [
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbMLeader',
      '270',
      '2',
      '300',
      'CONTEXT_DATA{',
      '40',
      '0.01',
      '140',
      '0.025',
      '301',
      '}',
      '42',
      '2.5'
    ]
    const mleader = new AcDbMLeader()
    mleader.dxfIn(
      AcDbDxfFiler.fromString(groups.join('\n') + '\n', { database: db })
    )
    expect(mleader.arrowheadSize).toBe(0.025)
    expect(mleader.contentScale).toBe(0.01)
  })

  it('scales entity-level arrowhead size by content scale when CONTEXT_DATA omits it', () => {
    const db = createWorkingDb()
    const groups = [
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbMLeader',
      '270',
      '2',
      '300',
      'CONTEXT_DATA{',
      '40',
      '0.01',
      '301',
      '}',
      '42',
      '2.5'
    ]
    const mleader = new AcDbMLeader()
    mleader.dxfIn(
      AcDbDxfFiler.fromString(groups.join('\n') + '\n', { database: db })
    )
    expect(mleader.arrowheadSize).toBeCloseTo(0.025)
    expect(mleader.contentScale).toBe(0.01)
  })

  const readTextSide = (contextSide: string[], presetSide: string[]) => {
    const db = createWorkingDb()
    const groups = [
      ...['100', 'AcDbEntity', '8', '0', '100', 'AcDbMLeader', '270', '2'],
      ...['300', 'CONTEXT_DATA{', '40', '1.0', '41', '4.0', '290', '1'],
      ...['304', 'NOTE', '12', '10.0', '22', '5.0', '32', '0.0'],
      ...contextSide,
      ...['301', '}', '172', '2'],
      ...presetSide
    ]
    const mleader = new AcDbMLeader()
    mleader.dxfIn(
      AcDbDxfFiler.fromString(groups.join('\n') + '\n', { database: db })
    )
    db.tables.blockTable.modelSpace.appendEntity(mleader)
    const renderer = createRenderer()
    mleader.subWorldDraw(renderer as any, false)
    return (renderer.mtext as jest.Mock).mock.calls[0][0].attachmentPoint
  }

  it('prefers the CONTEXT_DATA text side (171) over the preset side (179)', () => {
    expect(readTextSide(['171', '1'], ['179', '3'])).toBe(1)
    expect(readTextSide(['171', '3'], ['179', '1'])).toBe(3)
  })

  it('uses the preset text side when CONTEXT_DATA has none', () => {
    expect(readTextSide([], ['179', '3'])).toBe(3)
    expect(readTextSide(['171', '0'], ['179', '3'])).toBe(3)
  })

  it('still reads legacy flat dxfOutFields leader format', () => {
    const db = createWorkingDb()
    const written = new AcDbMLeader()
    written.contentType = AcDbMLeaderContentType.MTextContent
    written.doglegEnabled = true
    written.doglegLength = 5
    written.mtextContent = {
      text: 'legacy',
      anchorPoint: new AcGePoint3d(10, 20, 0)
    }
    written.addLeader({
      landingPoint: new AcGePoint3d(8, 20, 0),
      doglegVector: new AcGeVector3d(1, 0, 0),
      doglegLength: 5,
      leaderLines: [
        {
          vertices: [new AcGePoint3d(0, 0, 0), new AcGePoint3d(5, 10, 0)]
        }
      ]
    })
    db.tables.blockTable.modelSpace.appendEntity(written)

    const out = new AcDbDxfFiler()
    written.dxfOut(out)
    const dxf = ['0', 'MULTILEADER', out.toString()].join('\n')

    const readBack = new AcDbMLeader()
    db.tables.blockTable.modelSpace.appendEntity(readBack)
    const filer = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(filer.readItem()?.value).toBe('MULTILEADER')
    readBack.dxfIn(filer)

    expect(readBack.mtextContent?.text).toBe('legacy')
    expect(readBack.numberOfLeaders).toBe(1)
    expect(readBack.leaders[0].leaderLines[0].vertices).toHaveLength(2)
  })

  it('parses real AutoCAD mleader-sytle CONTEXT_DATA with zeroed code 44 height', () => {
    const db = createWorkingDb()
    const mleader = new AcDbMLeader()
    db.tables.blockTable.modelSpace.appendEntity(mleader)

    // Minimal reproduction of C:\Users\MI\Downloads\mleader-sytle.dxf yellow entity:
    // CONTEXT code 41=4, then code 44=0 (must not wipe height), common 172=2.
    const dxf = [
      '0',
      'MULTILEADER',
      '5',
      '2A2',
      '330',
      '1F',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbMLeader',
      '270',
      '2',
      '300',
      'CONTEXT_DATA{',
      '40',
      '1.0',
      '10',
      '1846.178406316028',
      '20',
      '1888.681276467012',
      '30',
      '0.0',
      '41',
      '4.0',
      '140',
      '4.0',
      '145',
      '2.0',
      '290',
      '1',
      '304',
      'yellow non-standard line',
      '11',
      '0.0',
      '21',
      '0.0',
      '31',
      '1.0',
      '340',
      '11',
      '12',
      '1848.178406316028',
      '22',
      '1891.269271009986',
      '32',
      '0.0',
      '13',
      '1.0',
      '23',
      '0.0',
      '33',
      '0.0',
      '42',
      '0.0',
      '43',
      '0.0',
      '44',
      '0.0',
      '45',
      '1.0',
      '170',
      '1',
      '90',
      '-1023410174',
      '172',
      '5',
      '296',
      '0',
      '302',
      'LEADER{',
      '290',
      '1',
      '291',
      '1',
      '10',
      '1838.178406316028',
      '20',
      '1888.681276467012',
      '30',
      '0.0',
      '11',
      '1.0',
      '21',
      '0.0',
      '31',
      '0.0',
      '40',
      '8.0',
      '304',
      'LEADER_LINE{',
      '10',
      '1825.318691156017',
      '20',
      '1875.438882374751',
      '30',
      '0.0',
      '91',
      '0',
      '305',
      '}',
      '303',
      '}',
      '301',
      '}',
      '340',
      '28F',
      '170',
      '1',
      '291',
      '1',
      '41',
      '8.0',
      '172',
      '2',
      '92',
      '-1023410174',
      '179',
      '1',
      '0',
      'ENDSEC'
    ].join('\n')

    const filer = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(filer.readItem()?.value).toBe('MULTILEADER')
    mleader.dxfIn(filer)

    expect(mleader.contentType).toBe(AcDbMLeaderContentType.MTextContent)
    expect(mleader.hasMText).toBe(true)
    expect(mleader.mtextContent?.text).toBe('yellow non-standard line')
    expect(mleader.mtextContent?.anchorPoint).toMatchObject({
      x: 1848.178406316028,
      y: 1891.269271009986,
      z: 0
    })
    // Code 44=0 must not destroy the real height from code 41.
    expect(mleader.textHeight).toBe(4)
    expect(mleader.textColor?.colorIndex).toBe(2)
    expect(mleader.numberOfLeaders).toBe(1)

    const renderer = createRenderer()
    const drawn = mleader.subWorldDraw(renderer as any, false)
    expect(drawn).toBeDefined()
    expect(renderer.mtext).toHaveBeenCalled()
    const mtextArg = (renderer.mtext as jest.Mock).mock.calls[0][0]
    expect(mtextArg.text).toBe('yellow non-standard line')
    expect(mtextArg.height).toBe(4)
  })

  it('reads the letter height from code 41, not the text box height in code 44', () => {
    // Text placed in a box with a defined height writes code 44 > 0. It used
    // to replace the letter height, so a 0.045 label was drawn 0.44 tall.
    const db = createWorkingDb()
    const groups = [
      ['100', 'AcDbEntity'],
      ['8', '0'],
      ['100', 'AcDbMLeader'],
      ['270', '2'],
      ['300', 'CONTEXT_DATA{'],
      ['40', '1.0'],
      ['41', '0.045'],
      ['290', '1'],
      ['304', 'NOTE A'],
      ['12', '4.95'],
      ['22', '1.6225'],
      ['32', '0.0'],
      ['43', '0.6'],
      ['44', '0.44'],
      ['301', '}'],
      ['172', '2']
    ].flat()
    const mleader = new AcDbMLeader()
    mleader.dxfIn(
      AcDbDxfFiler.fromString(groups.join('\n') + '\n', { database: db })
    )
    db.tables.blockTable.modelSpace.appendEntity(mleader)
    expect(mleader.textHeight).toBe(0.045)

    const renderer = createRenderer()
    mleader.subWorldDraw(renderer as any, false)
    expect((renderer.mtext as jest.Mock).mock.calls[0][0].height).toBe(0.045)
  })

  it('reads the letter height the same way in per-scale context data', () => {
    const db = createWorkingDb()
    const groups = [
      ['100', 'AcDbObjectContextData'],
      ['70', '4'],
      ['290', '1'],
      ['100', 'AcDbAnnotScaleObjectContextData'],
      ['340', '1F'],
      ['100', 'AcDbMLeaderObjectContextData'],
      ['40', '1.0'],
      ['41', '0.045'],
      ['44', '0.44']
    ].flat()
    const context = new AcDbMLeaderObjectContextData()
    context.dxfIn(
      AcDbDxfFiler.fromString(groups.join('\n') + '\n', { database: db })
    )
    expect(context.textHeight).toBe(0.045)
  })

  it('passes width 0 for auto-sized MLeader text so CJK labels do not soft-wrap', () => {
    // Handle 1549: textWidth=0 with fullwidth "（配焊）". A fabricated wrap
    // column of length×height was narrower than TrueType advances and broke
    // the closing parenthesis onto the next line.
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)
    mleader.contentType = AcDbMLeaderContentType.MTextContent
    mleader.hasMText = true
    mleader.textHeight = 15.75
    mleader.textWidth = 0
    mleader.mtextContent = {
      text: '（配焊）',
      anchorPoint: new AcGePoint3d(1342, 623, 0)
    }

    const renderer = createRenderer()
    mleader.subWorldDraw(renderer as any, false)

    expect(renderer.mtext).toHaveBeenCalled()
    const mtextArg = (renderer.mtext as jest.Mock).mock.calls[0][0]
    expect(mtextArg.text).toBe('（配焊）')
    expect(mtextArg.width).toBe(0)
    expect(mtextArg.height).toBe(15.75)
  })

  it('extends underlined dogleg landing to contentBasePosition even when doglegLength is undersized', () => {
    // Handle 1549: doglegLength≈2.7 but contentBase is ~70 units away under
    // "（配焊）". GstarCAD draws the full underline; length alone was too short.
    const db = createWorkingDb()
    const mleader = new AcDbMLeader()
    mleader.doglegEnabled = true
    mleader.textLeftAttachmentType = 5
    mleader.textRightAttachmentType = 5
    mleader.doglegLength = 2.705
    mleader.contentBasePosition = new AcGePoint3d(1275.419, 602.118, 0)
    const leaderIndex = mleader.addLeader({
      lastLeaderLinePoint: new AcGePoint3d(1345.537, 602.118, 0),
      lastLeaderLinePointSet: true,
      doglegVector: new AcGeVector3d(-1, 0, 0),
      doglegVectorSet: true,
      doglegLength: 2.705
    })
    mleader.addLeaderLine(leaderIndex, [
      new AcGePoint3d(1406.346, 663.239, 0)
    ])
    db.tables.blockTable.modelSpace.appendEntity(mleader)

    const renderer = createRenderer()
    const landingSegments: Array<{ x: number; y: number }[]> = []
    renderer.lines.mockImplementation((points: unknown[]) => {
      const pts = points as Array<{ x: number; y: number }>
      if (
        pts.length === 2 &&
        Math.abs(pts[0].y - pts[1].y) < 1e-6 &&
        Math.abs(pts[0].x - pts[1].x) > 10
      ) {
        landingSegments.push(pts)
      }
      return { kind: 'lines', points }
    })

    mleader.subWorldDraw(renderer as any, false)

    expect(landingSegments.length).toBeGreaterThanOrEqual(1)
    const landing = landingSegments[0]
    const span = Math.abs(landing[0].x - landing[1].x)
    expect(span).toBeCloseTo(70.118, 2)
  })

  it('keeps the dogleg length when a right-side leader has no underline (#404)', () => {
    // contentBase is the start of the LEFT-side leader, i.e. behind the text
    // for a leader attached on the right. The landing must stop at its own
    // dogleg length instead of running through the text.
    const db = createWorkingDb()
    const mleader = new AcDbMLeader()
    mleader.doglegEnabled = true
    mleader.doglegLength = 2
    mleader.textLeftAttachmentType = 1
    mleader.textRightAttachmentType = 1
    mleader.contentBasePosition = new AcGePoint3d(-0.5, 0, 0)
    const leaderIndex = mleader.addLeader({
      lastLeaderLinePoint: new AcGePoint3d(7.75, 0, 0),
      lastLeaderLinePointSet: true,
      doglegVector: new AcGeVector3d(-1, 0, 0),
      doglegVectorSet: true,
      doglegLength: 2
    })
    mleader.addLeaderLine(leaderIndex, [new AcGePoint3d(20, -5, 0)])
    db.tables.blockTable.modelSpace.appendEntity(mleader)

    const renderer = createRenderer()
    const landingSegments: Array<{ x: number; y: number }[]> = []
    renderer.lines.mockImplementation((points: unknown[]) => {
      const pts = points as Array<{ x: number; y: number }>
      if (pts.length === 2 && Math.abs(pts[0].y - pts[1].y) < 1e-6) {
        landingSegments.push(pts)
      }
      return { kind: 'lines', points }
    })

    mleader.subWorldDraw(renderer as any, false)

    expect(landingSegments.length).toBeGreaterThanOrEqual(1)
    const landing = landingSegments[0]
    expect(Math.abs(landing[0].x - landing[1].x)).toBeCloseTo(2, 6)
  })

  it('falls back to contentBasePosition when no dogleg length is available', () => {
    const db = createWorkingDb()
    const mleader = new AcDbMLeader()
    mleader.doglegEnabled = true
    mleader.doglegLength = 0
    mleader.contentBasePosition = new AcGePoint3d(13, 0, 0)
    const leaderIndex = mleader.addLeader({
      lastLeaderLinePoint: new AcGePoint3d(10, 0, 0),
      lastLeaderLinePointSet: true,
      doglegVector: new AcGeVector3d(1, 0, 0),
      doglegVectorSet: true,
      doglegLength: 0
    })
    mleader.addLeaderLine(leaderIndex, [new AcGePoint3d(0, -5, 0)])
    db.tables.blockTable.modelSpace.appendEntity(mleader)

    const renderer = createRenderer()
    const landingSegments: Array<{ x: number; y: number }[]> = []
    renderer.lines.mockImplementation((points: unknown[]) => {
      const pts = points as Array<{ x: number; y: number }>
      if (pts.length === 2 && Math.abs(pts[0].y - pts[1].y) < 1e-6) {
        landingSegments.push(pts)
      }
      return { kind: 'lines', points }
    })

    mleader.subWorldDraw(renderer as any, false)

    expect(landingSegments.length).toBeGreaterThanOrEqual(1)
    const landing = landingSegments[0]
    expect(Math.abs(landing[0].x - landing[1].x)).toBeCloseTo(3, 6)
  })

  it('extends underline landing under MText when contentBase is only the short dogleg end', () => {
    // Handles 2890 / 289F: textLeftAttachmentType=5 (underline), dogleg≈3.24
    // and contentBase sits at that short end, while TopRight text spans ~168
    // units further. AutoCAD draws the landing under the whole label.
    const db = createWorkingDb()
    const mleader = new AcDbMLeader()
    mleader.doglegEnabled = true
    mleader.doglegLength = 0.54
    mleader.landingGap = 0.7776
    mleader.textLeftAttachmentType = 5
    mleader.textRightAttachmentType = 5
    mleader.textHeight = 27
    mleader.textWidth = 0
    mleader.textAttachmentPoint = 3 // TopRight
    mleader.contentType = AcDbMLeaderContentType.MTextContent
    mleader.hasMText = true
    mleader.contentBasePosition = new AcGePoint3d(9439.979, 2759.029, 0)
    mleader.mtextContent = {
      text: '{\\C0;向上折90°}',
      anchorPoint: new AcGePoint3d(9605.226, 2796.984, 0)
    }
    mleader.textAnchor = new AcGePoint3d(9605.226, 2796.984, 0)
    const leaderIndex = mleader.addLeader({
      lastLeaderLinePoint: new AcGePoint3d(9436.739, 2759.029, 0),
      lastLeaderLinePointSet: true,
      doglegVector: new AcGeVector3d(1, 0, 0),
      doglegVectorSet: true,
      doglegLength: 3.24
    })
    mleader.addLeaderLine(leaderIndex, [
      new AcGePoint3d(9218.312, 2479.812, 0)
    ])
    db.tables.blockTable.modelSpace.appendEntity(mleader)

    const renderer = createRenderer()
    const landingSegments: Array<{ x: number; y: number }[]> = []
    renderer.lines.mockImplementation((points: unknown[]) => {
      const pts = points as Array<{ x: number; y: number }>
      if (
        pts.length === 2 &&
        Math.abs(pts[0].y - pts[1].y) < 1e-6 &&
        Math.abs(pts[0].x - pts[1].x) > 10
      ) {
        landingSegments.push(pts)
      }
      return { kind: 'lines', points }
    })

    mleader.subWorldDraw(renderer as any, false)

    expect(landingSegments.length).toBeGreaterThanOrEqual(1)
    const landing = landingSegments[0]
    const span = Math.abs(landing[0].x - landing[1].x)
    // Far edge is the TopRight text anchor (~168 beyond the elbow).
    expect(span).toBeGreaterThan(100)
    expect(Math.max(landing[0].x, landing[1].x)).toBeCloseTo(9605.226, 1)
  })

  it('keeps an explicit positive MLeader textWidth as the MTEXT wrap column', () => {
    const db = createWorkingDb()
    const mleader = createSimpleLeader(db)
    mleader.contentType = AcDbMLeaderContentType.MTextContent
    mleader.hasMText = true
    mleader.textHeight = 4
    mleader.textWidth = 40
    mleader.mtextContent = {
      text: 'wrapped label',
      anchorPoint: new AcGePoint3d(0, 0, 0)
    }

    const renderer = createRenderer()
    mleader.subWorldDraw(renderer as any, false)

    const mtextArg = (renderer.mtext as jest.Mock).mock.calls[0][0]
    expect(mtextArg.width).toBe(40)
  })

  it('draws block content (circle tag) with attribute number overrides', () => {
    // Mirrors DWG handles 2E163/2E164: contentType=BlockContent, block
    // _TagCircle (CIRCLE + ATTDEF TAGNUMBER), blockAttributes text "1".
    // Body goes through the cache with empty attribs; tag text is drawn as
    // WCS mtext siblings (width 0) so multi-digit numbers are not clipped.
    const db = createWorkingDb()

    const tagBlock = new AcDbBlockTableRecord()
    tagBlock.name = '_TagCircle'
    tagBlock.origin = new AcGePoint3d(0, 0, 0)
    const circle = new AcDbCircle()
    circle.center = new AcGePoint3d(0, 0, 0)
    circle.radius = 4
    tagBlock.appendEntity(circle)

    const attdef = new AcDbAttributeDefinition()
    attdef.tag = 'TAGNUMBER'
    attdef.textString = ''
    attdef.height = 3
    attdef.position = new AcGePoint3d(0, -1.5, 0)
    attdef.alignmentPoint = new AcGePoint3d(0, -1.5, 0)
    attdef.hasAlignmentPoint = true
    attdef.horizontalMode = AcDbTextHorizontalMode.CENTER
    tagBlock.appendEntity(attdef)
    db.tables.blockTable.add(tagBlock)

    const mleader = createSimpleLeader(db)
    mleader.arrowheadId = '_NONE'
    mleader.contentType = AcDbMLeaderContentType.BlockContent
    mleader.hasBlock = true
    mleader.blockContent = {
      blockContentId: tagBlock.objectId,
      position: new AcGePoint3d(100, 200, 0),
      scale: new AcGeVector3d(12, 12, 12),
      rotation: 0,
      transformationMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    }
    // Match DWG balloons: tip vertex only; connection stored at block center.
    const leader = (mleader as any)._leaders[0]
    leader.lastLeaderLinePoint = new AcGePoint3d(100, 200, 0)
    leader.lastLeaderLinePointSet = true
    leader.leaderLines[0].vertices = [new AcGePoint3d(0, 0, 0)]
    mleader.contentBasePosition = new AcGePoint3d(100, 200, 0)
    mleader.blockAttributes = [
      { id: attdef.objectId, index: 1, width: 0, text: '10' }
    ]

    const cacheResult = {
      kind: 'block-body',
      applyMatrix() {
        return this
      },
      addChild() {},
      fastDeepClone() {
        return this
      },
      userData: {}
    }
    const drawSpy = jest
      .spyOn(AcDbRenderingCache.instance, 'draw')
      .mockReturnValue(cacheResult as never)

    const renderer = createRenderer()
    const drawn = mleader.subWorldDraw(renderer as any, false)

    expect(drawn).toBeDefined()
    expect(drawSpy).toHaveBeenCalledTimes(1)
    expect(drawSpy.mock.calls[0][1]).toBe(tagBlock)
    // Attributes are not passed through the cache inverse path.
    expect(drawSpy.mock.calls[0][3]).toEqual([])
    // One-shot content blocks skip caching.
    expect(drawSpy.mock.calls[0][4]).toBe(false)

    expect(renderer.mtext).toHaveBeenCalled()
    const mtextArg = (renderer.mtext as jest.Mock).mock.calls[0][0]
    expect(mtextArg.text).toBe('10')
    expect(mtextArg.width).toBe(0)
    expect(mtextArg.height).toBeCloseTo(36)
    // MiddleCenter at the block insertion (circle center).
    expect(mtextArg.position.x).toBeCloseTo(100)
    expect(mtextArg.position.y).toBeCloseTo(200)
    expect(mtextArg.attachmentPoint).toBe(5) // MiddleCenter

    // Leader lines must still be present alongside block content.
    expect(renderer.lines).toHaveBeenCalled()
    // Leader end is clipped to the circle edge (r=4*scale=48), not the center.
    const linePoints = (renderer.lines as jest.Mock).mock.calls[0][0] as Array<{
      x: number
      y: number
    }>
    const tip = linePoints[0]
    const end = linePoints[linePoints.length - 1]
    const cx = 100
    const cy = 200
    const distEnd = Math.hypot(end.x - cx, end.y - cy)
    expect(distEnd).toBeCloseTo(48, 5)
    expect(Math.hypot(tip.x - cx, tip.y - cy)).toBeGreaterThan(48)

    expect(renderer.group).toHaveBeenCalled()
    const topGroup = (renderer.group as jest.Mock).mock.calls.find(
      (call: unknown[]) =>
        Array.isArray(call[0]) &&
        (call[0] as unknown[]).some(
          (e: unknown) => (e as { kind?: string }).kind === 'block-body'
        )
    )
    expect(topGroup).toBeDefined()
    const topChildren = topGroup![0] as unknown[]
    expect(topChildren.length).toBeGreaterThanOrEqual(2)

    const transform = drawSpy.mock.calls[0][5] as {
      toArray: () => number[]
    }
    const elements = transform.toArray()
    expect(elements[12]).toBeCloseTo(100)
    expect(elements[13]).toBeCloseTo(200)

    drawSpy.mockRestore()
  })

  it('preserves block content elevation in the content transform', () => {
    const db = createWorkingDb()

    const tagBlock = new AcDbBlockTableRecord()
    tagBlock.name = '_TagCircle'
    tagBlock.origin = new AcGePoint3d(0, 0, 0)
    const circle = new AcDbCircle()
    circle.radius = 4
    tagBlock.appendEntity(circle)
    db.tables.blockTable.add(tagBlock)

    const mleader = createSimpleLeader(db)
    mleader.arrowheadId = '_NONE'
    mleader.contentType = AcDbMLeaderContentType.BlockContent
    mleader.hasBlock = true
    mleader.blockContent = {
      blockContentId: tagBlock.objectId,
      position: new AcGePoint3d(100, 200, 50),
      scale: new AcGeVector3d(1, 1, 1),
      rotation: 0,
      transformationMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    }

    const cacheResult = {
      applyMatrix() {
        return this
      },
      addChild() {},
      fastDeepClone() {
        return this
      },
      userData: {}
    }
    const drawSpy = jest
      .spyOn(AcDbRenderingCache.instance, 'draw')
      .mockReturnValue(cacheResult as never)

    mleader.subWorldDraw(createRenderer() as any, false)

    expect(drawSpy).toHaveBeenCalledTimes(1)
    const transform = drawSpy.mock.calls[0][5] as {
      toArray: () => number[]
    }
    const elements = transform.toArray()
    expect(elements[12]).toBeCloseTo(100)
    expect(elements[13]).toBeCloseTo(200)
    expect(elements[14]).toBeCloseTo(50)

    drawSpy.mockRestore()
  })
})
