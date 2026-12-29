import { AcGeMatrix3d, AcGePoint3d } from '@mlightcad/geometry-engine'

import { AcDbBlockTableRecord } from '../src/database'
import {
  AcDbArc,
  AcDbBlockReference,
  AcDbCircle,
  AcDbLine,
  AcDbMText,
  AcDbPolyline,
  AcDbTchCoord,
  AcDbTchDimension,
  AcDbTchDrawingIndex,
  AcDbTchElevation,
  AcDbTchEntity,
  AcDbTchEquipment,
  AcDbTchMepSegment,
  AcDbTchMountRoof,
  AcDbTchMText,
  AcDbTchOpening,
  AcDbTchOutline,
  AcDbTchPath,
  AcDbTchRadiusDim,
  AcDbTchSheet,
  AcDbTchSlab,
  AcDbTchSpace,
  AcDbTchStair,
  AcDbTchText,
  AcDbTchWall,
  AcDbText
} from '../src/entity'
import { AcDbProxyGraphicType } from '../src/misc/proxyGraphic'
import { setupWorkingDatabase } from '../test-utils/entityTestUtils'

function writeUint32LE(buffer: Uint8Array, offset: number, value: number) {
  new DataView(buffer.buffer, buffer.byteOffset + offset, 4).setUint32(
    0,
    value,
    true
  )
}

function writeDoubleLE(buffer: Uint8Array, offset: number, value: number) {
  new DataView(buffer.buffer, buffer.byteOffset + offset, 8).setFloat64(
    0,
    value,
    true
  )
}

function buildPolylineProxyGraphic(
  points: Array<[number, number, number]>
): Uint8Array {
  const dataSize = 4 + points.length * 24
  const chunkSize = 8 + dataSize
  const buffer = new Uint8Array(8 + chunkSize)
  writeUint32LE(buffer, 8, chunkSize)
  writeUint32LE(buffer, 12, AcDbProxyGraphicType.Polyline)
  writeUint32LE(buffer, 16, points.length)
  let offset = 20
  for (const [x, y, z] of points) {
    writeDoubleLE(buffer, offset, x)
    writeDoubleLE(buffer, offset + 8, y)
    writeDoubleLE(buffer, offset + 16, z)
    offset += 24
  }
  return buffer
}

describe('AcDbTchEntity family', () => {
  beforeEach(() => {
    setupWorkingDatabase()
  })

  it('builds straight, curved, and curtain wall primitives with accurate extents and properties', () => {
    const wall = new AcDbTchWall()
    wall.tchKind = 'TCH_WALL'
    wall.layer = 'WALL'
    wall.start.set(0, 0, 0)
    wall.end.set(3000, 0, 0)
    wall.leftOffset = 120
    wall.rightOffset = 120
    wall.rawProperties = { Material: 'Concrete' }

    const prims = wall.buildPrimitives()
    expect(prims).toHaveLength(4)
    expect(prims.every(p => p instanceof AcDbLine)).toBe(true)

    const ext = wall.geometricExtents
    expect(ext.isEmpty()).toBe(false)
    expect(ext.min.x).toBeCloseTo(0, 3)
    expect(ext.max.x).toBeCloseTo(3000, 3)
    expect(ext.min.y).toBeCloseTo(-120, 3)
    expect(ext.max.y).toBeCloseTo(120, 3)

    const exploded = wall.explode()
    expect(exploded).toHaveLength(4)
    expect(exploded[0]?.layer).toBe('WALL')

    // Transform updates world extents and exploded primitives
    wall.transformBy(AcGeMatrix3d.makeTranslation(new AcGePoint3d(500, 200, 0)))
    const movedExt = wall.geometricExtents
    expect(movedExt.min.x).toBeCloseTo(500, 3)
    expect(movedExt.max.y).toBeCloseTo(320, 3)

    // Property groups include general and tianzheng; proxy metadata is omitted
    const groups = wall.properties.groups
    expect(groups.some(g => g.groupName === 'proxy')).toBe(false)
    const tzGroup = groups.find(g => g.groupName === 'tianzheng')
    expect(tzGroup).toBeDefined()
    expect(
      tzGroup?.properties.find(p => p.name === 'thickness')?.accessor.get()
    ).toBe(240)
    expect(
      tzGroup?.properties.find(p => p.name === 'Material')?.accessor.get()
    ).toBe('Concrete')
    expect(
      tzGroup?.properties.find(p => p.name === 'Material')?.skipTranslation
    ).toBe(true)
    expect(
      tzGroup?.properties.find(p => p.name === 'startX')?.accessor.get()
    ).toBe(500)
    expect(
      tzGroup?.properties.find(p => p.name === 'startY')?.accessor.get()
    ).toBe(200)

    // Curved wall
    const curved = new AcDbTchWall()
    curved.start.set(0, 0, 0)
    curved.end.set(2000, 0, 0)
    curved.bulge = 0.4
    curved.leftOffset = 100
    curved.rightOffset = 100
    const curvedPrims = curved.buildPrimitives()
    expect(curvedPrims.some(p => p instanceof AcDbPolyline)).toBe(true)

    // Curtain wall mullions
    const curtain = new AcDbTchWall()
    curtain.start.set(0, 0, 0)
    curtain.end.set(3600, 0, 0)
    curtain.isCurtainWall = true
    curtain.mullionSpacing = 1200
    expect(curtain.buildPrimitives().length).toBeGreaterThan(4)
  })

  it('builds single-leaf, double-leaf, window, and corner opening symbols', () => {
    const door = new AcDbTchOpening()
    door.tchKind = 'TCH_OPENING'
    door.center.set(1500, 0, 0)
    door.width = 900
    door.halfThickness = 120
    door.swingType = 1
    door.label = 'M0921'
    const doorPrims = door.buildPrimitives()
    expect(doorPrims.some(p => p instanceof AcDbArc)).toBe(true)
    expect(doorPrims.some(p => p instanceof AcDbText)).toBe(true)

    const doubleDoor = new AcDbTchOpening()
    doubleDoor.width = 1500
    doubleDoor.swingType = 2
    expect(
      doubleDoor.buildPrimitives().filter(p => p instanceof AcDbArc)
    ).toHaveLength(2)

    const windowEnt = new AcDbTchOpening()
    windowEnt.width = 1800
    windowEnt.swingType = 0
    expect(windowEnt.buildPrimitives().every(p => p instanceof AcDbLine)).toBe(
      true
    )

    const cornerWin = new AcDbTchOpening()
    cornerWin.width = 1500
    cornerWin.secondWidth = 1200
    cornerWin.swingType = 4
    expect(cornerWin.buildPrimitives().length).toBeGreaterThanOrEqual(8)
  })

  it('scales unit-sized library plan blocks instead of drawing a synthetic symbol', () => {
    const win = new AcDbTchOpening()
    win.center.set(1000, 0, 0)
    win.width = 1500
    win.halfThickness = 120
    win.swingType = 0
    win.blockName = '$WINLIB2D$00000001'
    const winPrims = win.buildPrimitives()
    expect(winPrims).toHaveLength(1)
    const winRef = winPrims[0] as AcDbBlockReference
    expect(winRef).toBeInstanceOf(AcDbBlockReference)
    expect(winRef.position.x).toBeCloseTo(1000)
    expect(winRef.scaleFactors.x).toBeCloseTo(1500)
    expect(winRef.scaleFactors.y).toBeCloseTo(240)

    const door = new AcDbTchOpening()
    door.width = 900
    door.halfThickness = 120
    door.swingType = 1
    door.flipY = true
    door.label = 'M0921'
    door.blockName = '$DorLib2D$00000001'
    const doorPrims = door.buildPrimitives()
    expect(doorPrims).toHaveLength(2)
    const doorRef = doorPrims[0] as AcDbBlockReference
    expect(doorRef.position.y).toBeCloseTo(-120)
    expect(doorRef.scaleFactors.y).toBeCloseTo(-900)
    expect(doorPrims[1]).toBeInstanceOf(AcDbText)
  })

  it('falls back to 2D plan symbol when opening block is a 3D or full-size block', () => {
    const db = setupWorkingDatabase()
    const twoDoor = new AcDbTchOpening()
    twoDoor.database = db
    twoDoor.width = 1200
    twoDoor.secondWidth = 900
    twoDoor.halfThickness = 100
    twoDoor.swingType = 2
    twoDoor.flipX = true
    twoDoor.blockName = '$TCHSYS$TWODOOR'

    const prims = twoDoor.buildPrimitives()
    expect(prims.some(p => p instanceof AcDbBlockReference)).toBe(false)
    const arcs = prims.filter(p => p instanceof AcDbArc) as AcDbArc[]
    expect(arcs.map(a => a.radius).sort((a, b) => a - b)).toEqual([300, 900])

    // Also guard non-unit custom blocks in the block table regardless of name
    const fullSizeBtr = new AcDbBlockTableRecord()
    fullSizeBtr.name = 'CUSTOM_FULL_DOOR'
    fullSizeBtr.appendEntity(
      new AcDbLine(new AcGePoint3d(-450, 0, 0), new AcGePoint3d(450, 0, 2100))
    )
    db.tables.blockTable.add(fullSizeBtr)

    const customDoor = new AcDbTchOpening()
    customDoor.database = db
    customDoor.width = 1200
    customDoor.swingType = 1
    customDoor.blockName = 'CUSTOM_FULL_DOOR'
    expect(
      customDoor.buildPrimitives().some(p => p instanceof AcDbBlockReference)
    ).toBe(false)
  })

  it('keeps opening labels readable for openings facing down or left', () => {
    const labelRotation = (rotation: number) => {
      const op = new AcDbTchOpening()
      op.width = 1500
      op.swingType = 0
      op.rotation = rotation
      op.label = 'C1'
      const text = op
        .buildPrimitives()
        .find(p => p instanceof AcDbText) as AcDbText
      return text.rotation
    }
    expect(labelRotation(0)).toBeCloseTo(0)
    expect(labelRotation(Math.PI / 2)).toBeCloseTo(Math.PI / 2)
    expect(labelRotation(Math.PI)).toBeCloseTo(2 * Math.PI)
    expect(labelRotation((3 * Math.PI) / 2)).toBeCloseTo((5 * Math.PI) / 2)
  })

  it('builds room spaces, schedule sheets, stairs, roofs, and slabs', () => {
    const space = new AcDbTchSpace()
    space.vertices = [
      { x: 0, y: 0 },
      { x: 4000, y: 0 },
      { x: 4000, y: 3000 },
      { x: 0, y: 3000 }
    ]
    space.name = '主卧'
    space.areaM2 = 12.0
    space.labelPosition = new AcGePoint3d(2000, 1500, 0)
    const spacePrims = space.buildPrimitives()
    expect(spacePrims.some(p => p instanceof AcDbPolyline)).toBe(true)
    expect(spacePrims.filter(p => p instanceof AcDbText)).toHaveLength(2)

    const sheet = new AcDbTchSheet()
    sheet.rowHeights = [600, 500]
    sheet.colWidths = [1200, 1800]
    sheet.title = '门窗表'
    sheet.cells = [{ row: 0, col: 0, text: 'M1', height: 300 }]
    expect(sheet.buildPrimitives().length).toBeGreaterThanOrEqual(7)

    const stair = new AcDbTchStair()
    stair.stairType = 'parallel'
    stair.width = 2600
    stair.length = 5400
    stair.stepCount = 9
    expect(stair.buildPrimitives().length).toBeGreaterThan(10)

    const arcStair = new AcDbTchStair()
    arcStair.stairType = 'arc'
    arcStair.innerRadius = 1200
    arcStair.outerRadius = 2400
    arcStair.stepCount = 8
    expect(arcStair.buildPrimitives().some(p => p instanceof AcDbArc)).toBe(
      true
    )

    const roof = new AcDbTchMountRoof()
    roof.loops = [
      {
        vertices: [
          { x: 0, y: 0 },
          { x: 6000, y: 0 },
          { x: 6000, y: 4000 },
          { x: 0, y: 4000 }
        ],
        closed: true
      }
    ]
    roof.ridgeSegments = [
      {
        start: new AcGePoint3d(1000, 2000, 0),
        end: new AcGePoint3d(5000, 2000, 0)
      }
    ]
    expect(roof.buildPrimitives()).toHaveLength(2)

    const stepSlab = new AcDbTchSlab()
    stepSlab.slabKind = 'step'
    stepSlab.stepCount = 3
    stepSlab.offsetWidth = 300
    stepSlab.loops = [
      {
        vertices: [
          { x: 0, y: 0 },
          { x: 2000, y: 0 }
        ],
        closed: false
      }
    ]
    expect(stepSlab.buildPrimitives()).toHaveLength(4)
  })

  it('builds text, mtext, annotations, and MEP primitives', () => {
    const title = new AcDbTchText()
    title.text = '一层平面图'
    title.subText = '1:100'
    title.height = 500
    title.showDoubleRule = true
    expect(title.buildPrimitives()).toHaveLength(4)

    const mt = new AcDbTchMText()
    mt.contents = '说明:\\P1. 混凝土C30'
    mt.height = 300
    mt.width = 4000
    expect(mt.buildPrimitives()[0]).toBeInstanceOf(AcDbMText)

    const dim = new AcDbTchDimension()
    dim.baseLineStart.set(0, 1000, 0)
    dim.baseLineEnd.set(6000, 1000, 0)
    dim.measurePoints = [
      new AcGePoint3d(0, 0, 0),
      new AcGePoint3d(3300, 0, 0),
      new AcGePoint3d(6000, 0, 0)
    ]
    const dimPrims = dim.buildPrimitives()
    expect(dimPrims.filter(p => p instanceof AcDbText)).toHaveLength(2)

    const unsortedDim = new AcDbTchDimension()
    unsortedDim.baseLineStart.set(0, 1000, 0)
    unsortedDim.baseLineEnd.set(6000, 1000, 0)
    unsortedDim.measurePoints = [
      new AcGePoint3d(6000, 0, 0),
      new AcGePoint3d(0, 0, 0),
      new AcGePoint3d(3300, 0, 0)
    ]
    const extensionLines = unsortedDim
      .buildPrimitives()
      .filter(
        (p): p is AcDbLine => p instanceof AcDbLine && p.startPoint.y === 0
      )
    expect(extensionLines).toHaveLength(3)
    for (const line of extensionLines) {
      expect(line.endPoint.x).toBeCloseTo(line.startPoint.x)
    }

    const rdim = new AcDbTchRadiusDim()
    rdim.center.set(0, 0, 0)
    rdim.chordPoint.set(600, 0, 0)
    expect(rdim.buildPrimitives()).toHaveLength(2)

    const elev = new AcDbTchElevation()
    elev.text = '±0.000'
    expect(elev.buildPrimitives()).toHaveLength(4)

    const idx = new AcDbTchDrawingIndex()
    idx.upperText = '2'
    idx.lowerText = 'A-03'
    expect(idx.buildPrimitives().some(p => p instanceof AcDbCircle)).toBe(true)

    const coord = new AcDbTchCoord()
    coord.xLabel = 'X=312450.000'
    coord.yLabel = 'Y=508120.000'
    expect(coord.buildPrimitives()).toHaveLength(4)

    const duct = new AcDbTchMepSegment()
    duct.segmentKind = 'hvacDuct'
    duct.doubleLine = true
    duct.centerLine = true
    duct.width = 800
    duct.vertices = [
      { x: 0, y: 0 },
      { x: 5000, y: 0 }
    ]
    expect(duct.buildPrimitives()).toHaveLength(3)

    const equip = new AcDbTchEquipment()
    equip.circles = [{ center: { x: 100, y: 200, z: 0 }, radius: 150 }]
    equip.label = 'P-1'
    expect(equip.buildPrimitives()).toHaveLength(2)
  })

  it('falls back cleanly to binary proxy graphics when semantic primitives are empty', () => {
    const emptyPath = new AcDbTchPath()
    emptyPath.tchKind = 'TCH_CUSTOM'
    emptyPath.setProxyGraphic(
      buildPolylineProxyGraphic([
        [10, 20, 0],
        [110, 220, 0]
      ])
    )

    expect(emptyPath.buildPrimitives()).toHaveLength(0)

    const ext = emptyPath.geometricExtents
    expect(ext.isEmpty()).toBe(false)
    expect(ext.min.x).toBeCloseTo(10, 3)
    expect(ext.max.x).toBeCloseTo(110, 3)
    expect(ext.min.y).toBeCloseTo(20, 3)
    expect(ext.max.y).toBeCloseTo(220, 3)

    const linesResult = { id: 'fallback-lines', applyMatrix: jest.fn() }
    const groupResult = { id: 'fallback-group', applyMatrix: jest.fn() }
    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      lines: jest.fn(() => linesResult),
      group: jest.fn(() => groupResult)
    }
    expect(emptyPath.subWorldDraw(renderer as never)).toBe(groupResult)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
  })

  it('stamps the entity handle on every primitive drawable', () => {
    const path = new AcDbTchPath()
    path.objectId = '246'
    path.layer = 'AXIS'
    path.labels = [
      { text: '1', position: { x: 0, y: 0, z: 0 }, height: 500 },
      { text: '1', position: { x: 0, y: 9000, z: 0 }, height: 500 }
    ]
    const drawn: { objectId?: string; layerName?: string }[] = []
    const groupResult = { id: 'group', applyMatrix: jest.fn() }
    const renderer = {
      subEntityTraits: {},
      mtext: jest.fn(() => {
        const d = {}
        drawn.push(d)
        return d
      }),
      group: jest.fn(() => groupResult)
    }
    expect(path.subWorldDraw(renderer as never)).toBe(groupResult)
    expect(drawn).toHaveLength(2)
    for (const d of drawn) {
      expect(d.objectId).toBe('246')
      expect(d.layerName).toBe('AXIS')
    }
  })

  it('exposes inspector properties for every Tianzheng entity type', () => {
    const tzProps = (entity: AcDbTchEntity) =>
      entity.properties.groups.find(group => group.groupName === 'tianzheng')
        ?.properties ?? []
    const tzGet = (entity: AcDbTchEntity, name: string) =>
      tzProps(entity)
        .find(prop => prop.name === name)
        ?.accessor.get()

    const wall = new AcDbTchWall()
    wall.tchKind = 'TCH_WALL'
    wall.start.set(0, 0, 0)
    wall.end.set(3000, 0, 0)
    wall.leftOffset = 120
    wall.rightOffset = 80
    wall.rawProperties = { Material: 'Concrete', tchKind: 'ignored' }

    const opening = new AcDbTchOpening()
    opening.tchKind = 'TCH_OPENING'
    opening.width = 900
    opening.halfThickness = 120
    opening.label = 'M0921'
    opening.swingType = 4
    opening.secondWidth = 1500
    opening.cornerAngle = Math.PI / 2

    const space = new AcDbTchSpace()
    space.name = '主卧'
    space.areaM2 = 12

    const sheet = new AcDbTchSheet()
    sheet.rowHeights = [600, 500]
    sheet.colWidths = [1200, 1800]
    sheet.title = '门窗表'

    const outline = new AcDbTchOutline()
    outline.loops = [
      {
        vertices: [
          { x: 0, y: 0 },
          { x: 600, y: 0 },
          { x: 600, y: 600 },
          { x: 0, y: 600 }
        ],
        closed: true
      }
    ]
    outline.labels = [
      { text: 'KZ1', position: { x: 300, y: 300, z: 0 }, height: 200 }
    ]

    const stair = new AcDbTchStair()
    stair.stairType = 'parallel'
    stair.stepCount = 9

    const roof = new AcDbTchMountRoof()
    roof.loops = [
      {
        vertices: [
          { x: 0, y: 0 },
          { x: 6000, y: 0 },
          { x: 6000, y: 4000 }
        ],
        closed: true
      }
    ]
    roof.ridgeSegments = [
      {
        start: new AcGePoint3d(1000, 2000, 0),
        end: new AcGePoint3d(5000, 2000, 0)
      }
    ]

    const slab = new AcDbTchSlab()
    slab.slabKind = 'step'
    slab.stepCount = 3
    slab.offsetWidth = 300
    slab.loops = [
      {
        vertices: [
          { x: 0, y: 0 },
          { x: 2000, y: 0 }
        ],
        closed: false
      }
    ]

    const path = new AcDbTchPath()
    path.tchKind = 'TCH_AXIS'
    path.polylines = [
      {
        vertices: [
          { x: 0, y: 0 },
          { x: 0, y: 9000 }
        ]
      }
    ]
    path.circles = [{ center: { x: 0, y: 0, z: 0 }, radius: 400 }]
    path.labels = [{ text: '1', position: { x: 0, y: 0, z: 0 }, height: 500 }]

    const dim = new AcDbTchDimension()
    dim.baseLineStart.set(0, 1000, 0)
    dim.baseLineEnd.set(6000, 1000, 0)
    dim.measurePoints = [
      new AcGePoint3d(0, 0, 0),
      new AcGePoint3d(3300, 0, 0),
      new AcGePoint3d(6000, 0, 0)
    ]
    dim.overrides = ['<>', '3300']

    const radius = new AcDbTchRadiusDim()
    radius.center.set(0, 0, 0)
    radius.chordPoint.set(600, 0, 0)

    const elevation = new AcDbTchElevation()
    elevation.text = '±0.000'
    elevation.triangleHeight = 300
    elevation.shelfLength = 1500

    const index = new AcDbTchDrawingIndex()
    index.upperText = '2'
    index.lowerText = 'A-03'

    const coord = new AcDbTchCoord()
    coord.xLabel = 'X=1'
    coord.yLabel = 'Y=2'

    const text = new AcDbTchText()
    text.text = '一层平面图'
    text.obliqueAngle = 0.1
    text.subText = '1:100'
    text.subTextHeight = 250
    text.alignmentPoint = new AcGePoint3d(10, 20, 0)

    const mtext = new AcDbTchMText()
    mtext.contents = '说明'
    mtext.borderType = 1

    const duct = new AcDbTchMepSegment()
    duct.segmentKind = 'hvacDuct'
    duct.doubleLine = true
    duct.width = 800
    duct.height = 400
    duct.label = '800x400'
    duct.vertices = [
      { x: 0, y: 0, z: 0 },
      { x: 5000, y: 0, z: 0 }
    ]

    const equipment = new AcDbTchEquipment()
    equipment.equipmentKind = 'TCH_PUMP'
    equipment.label = 'P-1'

    const samples = [
      wall,
      opening,
      space,
      sheet,
      outline,
      stair,
      roof,
      slab,
      path,
      dim,
      radius,
      elevation,
      index,
      coord,
      text,
      mtext,
      duct,
      equipment
    ]

    for (const entity of samples) {
      expect(
        entity.properties.groups.some(group => group.groupName === 'proxy')
      ).toBe(false)
      const props = tzProps(entity)
      expect(props.some(prop => prop.name === 'tchKind')).toBe(true)
      expect(props.some(prop => prop.name === 'objectScale')).toBe(true)
      expect(props.length).toBeGreaterThan(2)
      expect(props.find(prop => prop.name === 'tchKind')?.type).toBe('enum')
    }

    expect(tzGet(wall, 'tchKind')).toBe('TCH_WALL')
    expect(tzGet(wall, 'thickness')).toBe(200)
    expect(tzGet(wall, 'startX')).toBe(0)
    expect(tzGet(wall, 'Material')).toBe('Concrete')
    wall.transformBy(AcGeMatrix3d.makeTranslation(new AcGePoint3d(500, 200, 0)))
    expect(tzGet(wall, 'startX')).toBe(500)
    expect(tzGet(wall, 'startY')).toBe(200)
    expect(tzGet(wall, 'endX')).toBe(3500)
    expect(tzProps(wall).filter(prop => prop.name === 'tchKind')).toHaveLength(
      1
    )

    expect(tzGet(opening, 'halfThickness')).toBe(120)
    expect(tzGet(opening, 'label')).toBe('M0921')
    expect(tzGet(opening, 'cornerAngle')).toBeCloseTo(Math.PI / 2)
    expect(tzGet(opening, 'secondWidth')).toBe(1500)

    expect(tzGet(space, 'roomName')).toBe('主卧')
    expect(tzGet(space, 'areaM2')).toBe(12)

    expect(tzGet(sheet, 'rowCount')).toBe(2)
    expect(tzGet(sheet, 'columnCount')).toBe(2)
    expect(tzGet(sheet, 'title')).toBe('门窗表')

    expect(tzGet(outline, 'closed')).toBe(true)
    expect(tzGet(outline, 'vertexCount')).toBe(4)
    expect(tzGet(outline, 'startX')).toBe(0)
    expect(tzGet(outline, 'label')).toBe('KZ1')

    expect(tzGet(stair, 'stairType')).toBe('parallel')
    expect(tzGet(stair, 'stepCount')).toBe(9)

    expect(tzGet(roof, 'vertexCount')).toBe(3)
    expect(tzGet(roof, 'ridgeCount')).toBe(1)
    expect(tzGet(roof, 'endX')).toBe(6000)

    expect(tzGet(slab, 'slabKind')).toBe('step')
    expect(tzGet(slab, 'stepCount')).toBe(3)
    expect(tzGet(slab, 'endX')).toBe(2000)

    expect(tzGet(path, 'tchKind')).toBe('TCH_AXIS')
    expect(tzGet(path, 'circleCount')).toBe(1)
    expect(tzGet(path, 'endY')).toBe(9000)
    expect(tzGet(path, 'label')).toBe('1')

    expect(tzGet(dim, 'spanCount')).toBe(2)
    expect(tzGet(dim, 'measurement')).toBeCloseTo(6000)
    expect(tzGet(dim, 'dimensionText')).toBe('3300')

    expect(tzGet(radius, 'radius')).toBeCloseTo(600)
    expect(tzGet(elevation, 'elevationText')).toBe('±0.000')
    expect(tzGet(elevation, 'triangleHeight')).toBe(300)
    expect(tzGet(index, 'upperText')).toBe('2')
    expect(tzGet(coord, 'xLabel')).toBe('X=1')

    expect(tzGet(text, 'text')).toBe('一层平面图')
    expect(tzGet(text, 'oblique')).toBeCloseTo(0.1)
    expect(tzGet(text, 'subTextHeight')).toBe(250)
    expect(tzGet(text, 'alignmentPointX')).toBe(10)

    expect(tzGet(mtext, 'contents')).toBe('说明')
    expect(tzGet(mtext, 'borderType')).toBe(1)
    expect(tzGet(mtext, 'attachmentPoint')).toBeDefined()

    expect(tzGet(duct, 'segmentKind')).toBe('hvacDuct')
    expect(tzGet(duct, 'doubleLine')).toBe(true)
    expect(tzGet(duct, 'startX')).toBe(0)
    expect(tzGet(duct, 'endX')).toBe(5000)
    expect(tzGet(duct, 'labelHeight')).toBe(300)

    expect(tzGet(equipment, 'equipmentKind')).toBe('TCH_PUMP')
    expect(tzGet(equipment, 'label')).toBe('P-1')
  })

  it('renders filled outline loops cleanly', () => {
    const col = new AcDbTchOutline()
    col.loops = [
      {
        vertices: [
          { x: 0, y: 0 },
          { x: 600, y: 0 },
          { x: 600, y: 600 },
          { x: 0, y: 600 }
        ],
        closed: true,
        filled: true
      }
    ]
    expect(col.buildPrimitives()).toHaveLength(2)
  })
})
