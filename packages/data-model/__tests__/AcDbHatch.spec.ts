import { AcCmColor } from '@mlightcad/common'
import {
  AcGeArea2d,
  AcGeCircArc2d,
  AcGeEllipseArc2d,
  AcGeLine2d,
  AcGeLoop2d,
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePolyline2d,
  AcGeSpline3d,
  AcGeVector3d
} from '@mlightcad/geometry-engine'

import {
  AcDbDxfCode,
  AcDbDxfFiler,
  acdbHostApplicationServices
} from '../src/base'
import {
  AcDbDatabase,
  AcDbSysVarManager,
  AcDbSystemVariables
} from '../src/database'
import {
  AcDbHatch,
  AcDbHatchObjectType,
  AcDbHatchPatternType,
  AcDbHatchStyle,
  AcDbPolyline
} from '../src/entity'
import {
  DEFAULT_HATCH_PATTERN_IMPERIAL,
  HATCH_BACKGROUND_COLOR_APP,
  HATCH_PATTERN_SOLID,
  AcDbOsnapMode,
  acdbEncodeMLeaderStyleRawColor
} from '../src/misc'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

const createWorkingDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

const createRectLoop = (x: number, y: number, w: number, h: number) =>
  new AcGePolyline2d(
    [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h }
    ],
    true
  )

describe('AcDbHatch', () => {
  it('treats LibreDWG _SOLID pattern name as solid fill', () => {
    createWorkingDb()
    const hatch = new AcDbHatch()
    hatch.patternName = '_SOLID'
    expect(hatch.isSolidFill).toBe(true)
    hatch.patternName = 'solid'
    expect(hatch.isSolidFill).toBe(true)
    hatch.patternName = HATCH_PATTERN_SOLID
    expect(hatch.isSolidFill).toBe(true)
    hatch.patternName = 'ANSI31'
    expect(hatch.isSolidFill).toBe(false)
  })

  it('exposes type names and public getters/setters', () => {
    createWorkingDb()
    const hatch = new AcDbHatch()

    expect(AcDbHatch.typeName).toBe('Hatch')
    expect(hatch.dxfTypeName).toBe('HATCH')

    expect(hatch.patternType).toBe(AcDbHatchPatternType.Predefined)
    expect(hatch.patternName).toBe('')
    expect(hatch.patternAngle).toBe(0)
    expect(hatch.patternScale).toBe(1)
    expect(hatch.hatchStyle).toBe(AcDbHatchStyle.Normal)
    expect(hatch.elevation).toBe(0)
    expect(hatch.definitionLines).toEqual([])
    expect(hatch.isSolidFill).toBe(false)

    hatch.patternType = AcDbHatchPatternType.Custom
    hatch.patternName = DEFAULT_HATCH_PATTERN_IMPERIAL
    hatch.patternAngle = Math.PI / 3
    hatch.patternScale = 2.5
    hatch.hatchStyle = AcDbHatchStyle.Outer
    hatch.elevation = 8
    hatch.isSolidFill = false
    hatch.definitionLines.push({
      angle: 0,
      base: { x: 0, y: 0 },
      offset: { x: 1, y: 1 },
      dashLengths: [1]
    })

    expect(hatch.patternType).toBe(AcDbHatchPatternType.Custom)
    expect(hatch.patternName).toBe(DEFAULT_HATCH_PATTERN_IMPERIAL)
    expect(hatch.patternAngle).toBeCloseTo(Math.PI / 3)
    expect(hatch.patternScale).toBeCloseTo(2.5)
    expect(hatch.hatchStyle).toBe(AcDbHatchStyle.Outer)
    expect(hatch.elevation).toBe(8)
    expect(hatch.definitionLines).toHaveLength(1)
    expect(hatch.isSolidFill).toBe(false)

    hatch.patternName = 'solid'
    expect(hatch.isSolidFill).toBe(true)

    hatch.patternName = DEFAULT_HATCH_PATTERN_IMPERIAL
    expect(hatch.isSolidFill).toBe(false)
  })

  it('expands predefined pattern names into scaled definition lines', () => {
    createWorkingDb()
    const hatch = new AcDbHatch()

    hatch.patternName = 'ansi31'
    expect(hatch.patternName).toBe('ansi31')
    expect(hatch.isSolidFill).toBe(false)
    expect(hatch.definitionLines).toHaveLength(1)
    expect(hatch.definitionLines[0].angle).toBeCloseTo(Math.PI / 4)
    expect(hatch.definitionLines[0].offset.y).toBeCloseTo(3.175 * Math.SQRT1_2)

    hatch.patternScale = 2
    expect(hatch.definitionLines).toHaveLength(1)
    expect(hatch.definitionLines[0].offset.y).toBeCloseTo(
      3.175 * 2 * Math.SQRT1_2
    )
  })

  it('applies hatch system variables when a new hatch is added to a database', () => {
    const db = createWorkingDb()
    const manager = AcDbSysVarManager.instance()
    const previousHpName = manager.getVar(AcDbSystemVariables.HPNAME, db)
    const previousHpAng = manager.getVar(AcDbSystemVariables.HPANG, db)
    const previousHpScale = manager.getVar(AcDbSystemVariables.HPSCALE, db)
    const previousHpAssoc = manager.getVar(AcDbSystemVariables.HPASSOC, db)
    const previousHpColor = manager.getVar(AcDbSystemVariables.HPCOLOR, db)
    const previousHpBackgroundColor = manager.getVar(
      AcDbSystemVariables.HPBACKGROUNDCOLOR,
      db
    )
    const previousHpLayer = manager.getVar(AcDbSystemVariables.HPLAYER, db)
    const previousHpTransparency = manager.getVar(
      AcDbSystemVariables.HPTRANSPARENCY,
      db
    )
    const previousHpIslandDetection = manager.getVar(
      AcDbSystemVariables.HPISLANDDETECTION,
      db
    )
    const previousHpDouble = manager.getVar(AcDbSystemVariables.HPDOUBLE, db)

    try {
      manager.setVar(
        AcDbSystemVariables.HPNAME,
        DEFAULT_HATCH_PATTERN_IMPERIAL,
        db
      )
      manager.setVar(AcDbSystemVariables.HPANG, Math.PI / 6, db)
      manager.setVar(AcDbSystemVariables.HPSCALE, 2, db)
      manager.setVar(AcDbSystemVariables.HPASSOC, 0, db)
      manager.setVar(AcDbSystemVariables.HPCOLOR, 'RGB:10,20,30', db)
      manager.setVar(AcDbSystemVariables.HPBACKGROUNDCOLOR, 'RGB:40,50,60', db)
      manager.setVar(AcDbSystemVariables.HPLAYER, 'HATCH_LAYER', db)
      manager.setVar(AcDbSystemVariables.HPTRANSPARENCY, '25', db)
      manager.setVar(AcDbSystemVariables.HPISLANDDETECTION, 2, db)
      manager.setVar(AcDbSystemVariables.HPDOUBLE, 1, db)

      const hatch = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(hatch)

      expect(hatch.layer).toBe('HATCH_LAYER')
      expect(hatch.color.RGB).toBe(0x0a141e)
      expect(hatch.transparency.percentage).toBe(25)
      expect(hatch.backgroundColor).toBeInstanceOf(AcCmColor)
      expect(hatch.backgroundColor?.RGB).toBe(0x28323c)
      expect(hatch.patternName).toBe(DEFAULT_HATCH_PATTERN_IMPERIAL)
      expect(hatch.patternAngle).toBeCloseTo(Math.PI / 6)
      expect(hatch.patternScale).toBe(2)
      expect(hatch.associative).toBe(false)
      expect(hatch.hatchStyle).toBe(AcDbHatchStyle.Ignore)
      expect(hatch.patternDouble).toBe(true)
      expect(hatch.definitionLines).toHaveLength(1)
      expect(hatch.definitionLines[0].offset.y).toBeCloseTo(
        3.175 * 2 * Math.SQRT1_2
      )
    } finally {
      manager.setVar(AcDbSystemVariables.HPNAME, previousHpName as string, db)
      manager.setVar(AcDbSystemVariables.HPANG, previousHpAng as number, db)
      manager.setVar(AcDbSystemVariables.HPSCALE, previousHpScale as number, db)
      manager.setVar(AcDbSystemVariables.HPASSOC, previousHpAssoc as number, db)
      manager.setVar(AcDbSystemVariables.HPCOLOR, previousHpColor as string, db)
      manager.setVar(
        AcDbSystemVariables.HPBACKGROUNDCOLOR,
        previousHpBackgroundColor as string,
        db
      )
      manager.setVar(AcDbSystemVariables.HPLAYER, previousHpLayer as string, db)
      manager.setVar(
        AcDbSystemVariables.HPTRANSPARENCY,
        previousHpTransparency as string,
        db
      )
      manager.setVar(
        AcDbSystemVariables.HPISLANDDETECTION,
        previousHpIslandDetection as number,
        db
      )
      manager.setVar(
        AcDbSystemVariables.HPDOUBLE,
        previousHpDouble as number,
        db
      )
    }
  })

  it('resolves color from HPCOLOR before CECOLOR until color is explicitly set', () => {
    const db = createWorkingDb()
    const manager = AcDbSysVarManager.instance()
    const previousHpColor = manager.getVar(AcDbSystemVariables.HPCOLOR, db)

    try {
      db.cecolor = new AcCmColor().setRGBValue(0x112233)
      manager.setVar(AcDbSystemVariables.HPCOLOR, 'RGB:10,20,30', db)

      const hatch = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(hatch)

      expect(hatch.color.RGB).toBe(0x0a141e)
      expect(hatch.resolvedColor.RGB).toBe(0x0a141e)

      manager.setVar(AcDbSystemVariables.HPCOLOR, 'RGB:40,50,60', db)
      expect(hatch.color.RGB).toBe(0x28323c)

      manager.setVar(AcDbSystemVariables.HPCOLOR, 'None', db)
      expect(hatch.color.RGB).toBe(0x112233)

      db.cecolor = new AcCmColor().setRGBValue(0x445566)
      expect(hatch.color.RGB).toBe(0x445566)

      hatch.color = new AcCmColor().setRGBValue(0x778899)
      manager.setVar(AcDbSystemVariables.HPCOLOR, 'RGB:1,2,3', db)
      db.cecolor = new AcCmColor().setRGBValue(0xaabbcc)

      expect(hatch.color.RGB).toBe(0x778899)
      expect(hatch.resolvedColor.RGB).toBe(0x778899)
    } finally {
      manager.setVar(
        AcDbSystemVariables.HPCOLOR,
        previousHpColor as AcCmColor,
        db
      )
    }
  })

  it('dxfInFields keeps DXF groups 62/420 instead of cloning HPCOLOR/CECOLOR', () => {
    const db = createWorkingDb()
    const manager = AcDbSysVarManager.instance()
    const previousHpColor = manager.getVar(AcDbSystemVariables.HPCOLOR, db)

    try {
      db.cecolor = new AcCmColor().setByLayer()
      manager.setVar(AcDbSystemVariables.HPCOLOR, 'None', db)

      const solid = [
        '10',
        0,
        '20',
        0,
        '30',
        0,
        '2',
        'SOLID',
        '70',
        1,
        '71',
        0,
        '91',
        0,
        '75',
        0,
        '76',
        1,
        '98',
        0
      ]

      const named = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(named)
      named.dxfIn(
        AcDbDxfFiler.fromString(
          [
            '100',
            'AcDbEntity',
            '8',
            '0',
            '62',
            254,
            '420',
            0xcfcfcf,
            '100',
            'AcDbHatch',
            ...solid
          ].join('\n') + '\n',
          { database: db }
        )
      )
      expect(named.color.RGB).toBe(0xcfcfcf)

      const unnamed = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(unnamed)
      unnamed.dxfIn(
        AcDbDxfFiler.fromString(
          ['100', 'AcDbEntity', '8', '0', '100', 'AcDbHatch', ...solid].join(
            '\n'
          ) + '\n',
          { database: db }
        )
      )
      expect(unnamed.color.colorIndex).toBe(256)

      const live = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(live)
      manager.setVar(AcDbSystemVariables.HPCOLOR, 'RGB:10,20,30', db)
      expect(live.color.RGB).toBe(0x0a141e)
    } finally {
      manager.setVar(
        AcDbSystemVariables.HPCOLOR,
        previousHpColor as AcCmColor,
        db
      )
    }
  })

  it('uses hatch system variables while rendering hatches without explicit pattern metadata', () => {
    const db = createWorkingDb()
    const manager = AcDbSysVarManager.instance()
    const previousHpName = manager.getVar(AcDbSystemVariables.HPNAME, db)
    const previousHpAng = manager.getVar(AcDbSystemVariables.HPANG, db)
    const previousHpScale = manager.getVar(AcDbSystemVariables.HPSCALE, db)

    try {
      manager.setVar(
        AcDbSystemVariables.HPNAME,
        DEFAULT_HATCH_PATTERN_IMPERIAL,
        db
      )
      manager.setVar(AcDbSystemVariables.HPANG, Math.PI / 8, db)
      manager.setVar(AcDbSystemVariables.HPSCALE, 3, db)

      const hatch = new AcDbHatch()
      hatch.add(createRectLoop(0, 0, 1, 1))
      const renderer = {
        subEntityTraits: {} as Record<string, unknown>,
        area: jest.fn((area: unknown) => ({ kind: 'area', area })),
        group: jest.fn()
      }

      hatch.subWorldDraw(renderer as never)

      expect(renderer.subEntityTraits.fillType).toMatchObject({
        solidFill: false,
        patternAngle: Math.PI / 8,
        definitionLines: hatch.definitionLines
      })
      expect(hatch.definitionLines).toHaveLength(1)
      expect(hatch.definitionLines[0].offset.y).toBeCloseTo(
        3.175 * 3 * Math.SQRT1_2
      )
    } finally {
      manager.setVar(AcDbSystemVariables.HPNAME, previousHpName as string, db)
      manager.setVar(AcDbSystemVariables.HPANG, previousHpAng as number, db)
      manager.setVar(AcDbSystemVariables.HPSCALE, previousHpScale as number, db)
    }
  })

  it('keeps imported explicit definition lines when pattern metadata is assigned', () => {
    const hatch = new AcDbHatch()
    hatch.definitionLines.push({
      angle: 0.25,
      base: { x: 1, y: 2 },
      offset: { x: 3, y: 4 },
      dashLengths: [5, -6]
    })

    hatch.patternName = DEFAULT_HATCH_PATTERN_IMPERIAL
    hatch.patternScale = 3

    expect(hatch.definitionLines).toEqual([
      {
        angle: 0.25,
        base: { x: 1, y: 2 },
        offset: { x: 3, y: 4 },
        dashLengths: [5, -6]
      }
    ])
  })

  it('does not apply entity pattern angle when explicit definition lines exist', () => {
    createWorkingDb()
    const hatch = new AcDbHatch()
    hatch.patternAngle = Math.PI / 4
    hatch.definitionLines.push({
      angle: Math.PI / 4,
      base: { x: 8812.5093594135, y: 10309.08680448488 },
      offset: { x: -1.4142135624, y: 1.4142135624 },
      dashLengths: []
    })
    hatch.add(createRectLoop(0, 0, 1, 1))

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn()
    }

    hatch.subWorldDraw(renderer as never)

    expect(hatch.patternAngle).toBeCloseTo(Math.PI / 4)
    expect(renderer.subEntityTraits.fillType).toMatchObject({
      patternAngle: 0,
      definitionLines: hatch.definitionLines
    })
  })

  it('bakes origin after pattern angle for render and DXF (AutoCAD order)', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    hatch.patternName = DEFAULT_HATCH_PATTERN_IMPERIAL
    hatch.patternAngle = Math.PI / 2
    hatch.patternScale = 1
    hatch.originPoint = { x: 10, y: 20 }
    hatch.add(createRectLoop(0, 0, 1, 1))

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn()
    }
    hatch.subWorldDraw(renderer as never)

    const fillType = renderer.subEntityTraits.fillType as {
      patternAngle: number
      definitionLines: Array<{
        angle: number
        base: { x: number; y: number }
        offset: { x: number; y: number }
        dashLengths: number[]
      }>
    }
    // Angle baked into lines so origin is applied as origin + R(base).
    expect(fillType.patternAngle).toBe(0)
    expect(fillType.definitionLines.length).toBeGreaterThan(0)

    const line = hatch.definitionLines[0]
    const cos = Math.cos(Math.PI / 2)
    const sin = Math.sin(Math.PI / 2)
    const expectedBase = {
      x: line.base.x * cos - line.base.y * sin + 10,
      y: line.base.x * sin + line.base.y * cos + 20
    }
    expect(fillType.definitionLines[0].base.x).toBeCloseTo(expectedBase.x)
    expect(fillType.definitionLines[0].base.y).toBeCloseTo(expectedBase.y)
    expect(fillType.definitionLines[0].angle).toBeCloseTo(
      line.angle + Math.PI / 2
    )

    const filer = new AcDbDxfFiler()
    hatch.dxfOutFields(filer)
    const dxf = filer.toString()
    const patternBase = dxf.match(/\n43\n([^\n]+)\n44\n([^\n]+)\n/)
    expect(patternBase).not.toBeNull()
    expect(Number(patternBase![1])).toBeCloseTo(expectedBase.x)
    expect(Number(patternBase![2])).toBeCloseTo(expectedBase.y)
  })

  it('applies HPORIGIN when HPORIGINMODE is 0', () => {
    const db = createWorkingDb()
    const manager = AcDbSysVarManager.instance()
    const previousOrigin = manager.getVar(AcDbSystemVariables.HPORIGIN, db)
    const previousMode = manager.getVar(AcDbSystemVariables.HPORIGINMODE, db)

    try {
      manager.setVar(AcDbSystemVariables.HPORIGINMODE, 0, db)
      manager.setVar(AcDbSystemVariables.HPORIGIN, { x: 3, y: 4, z: 0 }, db)

      const hatch = new AcDbHatch()
      hatch.applyPatternDefaultsFromSysVars(db)

      expect(hatch.originPoint.x).toBe(3)
      expect(hatch.originPoint.y).toBe(4)
    } finally {
      manager.setVar(
        AcDbSystemVariables.HPORIGIN,
        previousOrigin as { x: number; y: number; z: number },
        db
      )
      manager.setVar(
        AcDbSystemVariables.HPORIGINMODE,
        previousMode as number,
        db
      )
    }
  })

  it('supports add(), geometricExtents and properties accessors', () => {
    const hatch = new AcDbHatch()
    const emptyExtents = hatch.geometricExtents
    expect(emptyExtents.isEmpty()).toBe(true)

    hatch.add(createRectLoop(0, 0, 10, 5))
    hatch.add(createRectLoop(2, 1, 2, 2))
    hatch.add(createRectLoop(20, 2, 2, 3))
    hatch.elevation = 4

    const extents = hatch.geometricExtents
    expect(extents.min).toMatchObject({ x: 0, y: 0, z: 4 })
    expect(extents.max).toMatchObject({ x: 22, y: 5, z: 4 })

    const properties = hatch.properties
    expect(properties.type).toBe('Hatch')

    const patternGroup = properties.groups.find(g => g.groupName === 'pattern')
    const geometryGroup = properties.groups.find(
      g => g.groupName === 'geometry'
    )
    expect(patternGroup).toBeDefined()
    expect(geometryGroup).toBeDefined()

    const propertyValues: Record<string, unknown> = {
      patternType: AcDbHatchPatternType.UserDefined,
      patternName: 'TEST_PATTERN',
      patternAngle: Math.PI / 6,
      patternScale: 3.25,
      elevation: 6,
      shadeTintValue: 0.5,
      gradientStartColor: 0x112233,
      gradientEndColor: 0x445566,
      hatchObjectType: AcDbHatchObjectType.HatchObject
    }

    for (const group of [patternGroup!, geometryGroup!]) {
      for (const prop of group.properties) {
        prop.accessor.get()
        if (prop.editable && prop.accessor.set) {
          prop.accessor.set(propertyValues[prop.name] as never)
        }
        prop.accessor.get()
      }
    }

    const patternTypeProp = patternGroup!.properties.find(
      p => p.name === 'patternType'
    )
    expect(patternTypeProp?.options).toHaveLength(3)

    const areaProp = geometryGroup!.properties.find(p => p.name === 'area')
    expect(areaProp?.editable).toBe(false)
    expect((areaProp?.accessor.get() as number) > 0).toBe(true)

    expect(hatch.patternType).toBe(AcDbHatchPatternType.UserDefined)
    expect(hatch.patternName).toBe('TEST_PATTERN')
    expect(hatch.patternAngle).toBeCloseTo(Math.PI / 6)
    expect(hatch.patternScale).toBeCloseTo(3.25)
    expect(hatch.elevation).toBe(6)
  })

  it('updates geometricExtents when elevation changes', () => {
    const hatch = new AcDbHatch()
    hatch.add(createRectLoop(0, 0, 10, 5))

    expect(hatch.geometricExtents.min).toMatchObject({ x: 0, y: 0, z: 0 })

    hatch.elevation = 12

    expect(hatch.geometricExtents.min).toMatchObject({ x: 0, y: 0, z: 12 })
    expect(hatch.geometricExtents.max).toMatchObject({ x: 10, y: 5, z: 12 })
  })

  it('computes osnap points on hatch boundary loops', () => {
    const hatch = new AcDbHatch()
    hatch.add(createRectLoop(0, 0, 10, 5))
    hatch.elevation = 2

    const endPoints: Array<{ x: number; y: number; z: number }> = []
    hatch.subGetOsnapPoints(
      AcDbOsnapMode.EndPoint,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      endPoints
    )
    expect(endPoints.length).toBeGreaterThanOrEqual(4)

    const nearestPoints: Array<{ x: number; y: number; z: number }> = []
    hatch.subGetOsnapPoints(
      AcDbOsnapMode.Nearest,
      { x: 5, y: 6, z: 0 },
      { x: 0, y: 0, z: 0 },
      nearestPoints
    )
    expect(nearestPoints).toHaveLength(1)
    expect(nearestPoints[0]).toMatchObject({ x: 5, y: 5, z: 2 })

    const midPoints: Array<{ x: number; y: number; z: number }> = []
    hatch.subGetOsnapPoints(
      AcDbOsnapMode.MidPoint,
      { x: 5, y: 6, z: 0 },
      { x: 0, y: 0, z: 0 },
      midPoints
    )
    expect(midPoints.length).toBeGreaterThanOrEqual(4)

    const perpendicularPoints: Array<{ x: number; y: number; z: number }> = []
    hatch.subGetOsnapPoints(
      AcDbOsnapMode.Perpendicular,
      { x: 5, y: 6, z: 0 },
      { x: 0, y: 0, z: 0 },
      perpendicularPoints
    )
    expect(perpendicularPoints).toHaveLength(1)
    expect(perpendicularPoints[0]).toMatchObject({ x: 5, y: 5, z: 2 })
  })

  describe('with the normal (0,0,-1)', () => {
    // The OCS of the normal (0,0,-1) maps (x, y, z) to (-x, y, -z) in WCS.
    type Point = { x: number; y: number; z: number }

    const expectPoint = (actual: Point, expected: Point) => {
      expect(actual.x).toBeCloseTo(expected.x, 8)
      expect(actual.y).toBeCloseTo(expected.y, 8)
      expect(actual.z).toBeCloseTo(expected.z, 8)
    }

    const snap = (hatch: AcDbHatch, mode: AcDbOsnapMode, pick: Point) => {
      const points: Point[] = []
      hatch.subGetOsnapPoints(mode, pick, pick, points)
      return points
    }

    const createHatch = (loop: AcGePolyline2d | AcGeLoop2d) => {
      const hatch = new AcDbHatch()
      hatch.associative = false
      hatch.normal = new AcGeVector3d(0, 0, -1)
      hatch.elevation = 2
      hatch.add(loop)
      return hatch
    }

    it.each([
      ['polyline loop', () => createRectLoop(0, 0, 10, 5)],
      [
        'edge loop',
        () =>
          new AcGeLoop2d([
            new AcGeLine2d({ x: 0, y: 0 }, { x: 10, y: 0 }),
            new AcGeLine2d({ x: 10, y: 0 }, { x: 10, y: 5 }),
            new AcGeLine2d({ x: 10, y: 5 }, { x: 0, y: 5 }),
            new AcGeLine2d({ x: 0, y: 5 }, { x: 0, y: 0 })
          ])
      ]
    ])('returns osnap points of a %s in WCS', (_name, createLoop) => {
      // The boundary runs over x in [-10, 0] and y in [0, 5] at z = -2 in WCS.
      const hatch = createHatch(createLoop())

      const endPoints = snap(hatch, AcDbOsnapMode.EndPoint, {
        x: 0,
        y: 0,
        z: 0
      })
      expect(endPoints.length).toBeGreaterThanOrEqual(4)
      endPoints.forEach(point => {
        expect(point.x).toBeLessThanOrEqual(1e-9)
        expect(point.z).toBeCloseTo(-2, 8)
      })

      const pick = { x: -5, y: 6, z: -2 }
      for (const mode of [AcDbOsnapMode.Nearest, AcDbOsnapMode.Perpendicular]) {
        const points = snap(hatch, mode, pick)
        expect(points).toHaveLength(1)
        expectPoint(points[0], { x: -5, y: 5, z: -2 })
      }
    })

    it('returns tangent points of a circular arc edge in WCS', () => {
      // An upper unit half circle around (3,0) in OCS is an upper unit half
      // circle around (-3,0,-2) in WCS.
      const hatch = createHatch(
        new AcGeLoop2d([
          new AcGeCircArc2d({ x: 3, y: 0 }, 1, 0, Math.PI, false)
        ])
      )
      const pick = { x: -3, y: 3, z: -2 }
      const points = snap(hatch, AcDbOsnapMode.Tangent, pick)
      expect(points).toHaveLength(1)
      const [point] = points
      expect(point.z).toBeCloseTo(-2, 8)
      expect(Math.hypot(point.x + 3, point.y)).toBeCloseTo(1, 8)
      const radial = { x: point.x + 3, y: point.y }
      const toPick = { x: pick.x - point.x, y: pick.y - point.y }
      expect(radial.x * toPick.x + radial.y * toPick.y).toBeCloseTo(0, 8)
    })

    it('returns grip points in WCS and moves them by WCS offsets', () => {
      const hatch = createHatch(createRectLoop(0, 0, 10, 5))
      const expected = [
        { x: 0, y: 0, z: -2 },
        { x: -10, y: 0, z: -2 },
        { x: -10, y: 5, z: -2 },
        { x: 0, y: 5, z: -2 }
      ]
      const grips = hatch.subGetGripPoints()
      expect(grips).toHaveLength(4)
      grips.forEach((grip, i) => expectPoint(grip, expected[i]))

      hatch.subMoveGripPointsAt([1], { x: -1, y: 1, z: 0 })
      expectPoint(hatch.subGetGripPoints()[1], { x: -11, y: 1, z: -2 })
    })
  })

  it('draws empty/single/multi hatch areas and applies fill traits', () => {
    const makeRenderer = () => ({
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn((entities: unknown[]) => ({ kind: 'group', entities }))
    })

    const emptyHatch = new AcDbHatch()
    const emptyRenderer = makeRenderer()
    const emptyDraw = emptyHatch.subWorldDraw(emptyRenderer as never)
    expect(emptyRenderer.area).toHaveBeenCalledTimes(1)
    expect(emptyRenderer.group).not.toHaveBeenCalled()
    expect(emptyDraw).toMatchObject({ kind: 'area' })
    expect(
      (emptyRenderer.subEntityTraits.fillType as { solidFill: boolean })
        .solidFill
    ).toBe(false)

    // Open / non-closed edge loops must not fall back to raw `_geo` fill.
    const scrapHatch = new AcDbHatch()
    scrapHatch.isSolidFill = true
    scrapHatch.add(
      new AcGeLoop2d([
        new AcGeLine2d({ x: 0, y: 0 }, { x: 0, y: 200 }),
        new AcGeLine2d({ x: 10000, y: 8000 }, { x: 10200, y: 8000 }),
        new AcGeLine2d({ x: 5000, y: 100 }, { x: 5000, y: 300 })
      ])
    )
    const scrapRenderer = makeRenderer()
    expect(scrapHatch.subWorldDraw(scrapRenderer as never)).toBeUndefined()
    expect(scrapRenderer.area).not.toHaveBeenCalled()
    expect(scrapHatch.area).toBe(0)

    const singleHatch = new AcDbHatch()
    singleHatch.patternName = HATCH_PATTERN_SOLID
    singleHatch.definitionLines.push({
      angle: Math.PI / 4,
      base: { x: 0, y: 0 },
      offset: { x: 1, y: 0 },
      dashLengths: []
    })
    singleHatch.add(createRectLoop(0, 0, 3, 2))

    const singleRenderer = makeRenderer()
    const singleDraw = singleHatch.subWorldDraw(singleRenderer as never)
    expect(singleRenderer.area).toHaveBeenCalledTimes(1)
    expect(singleRenderer.group).not.toHaveBeenCalled()
    expect(singleDraw).toMatchObject({ kind: 'area' })
    expect(
      singleRenderer.subEntityTraits.fillType as {
        solidFill: boolean
        definitionLines: unknown[]
      }
    ).toMatchObject({
      solidFill: true,
      definitionLines: singleHatch.definitionLines
    })

    const multiHatch = new AcDbHatch()
    multiHatch.add(createRectLoop(0, 0, 2, 2))
    multiHatch.add(createRectLoop(5, 0, 2, 2))

    const multiRenderer = makeRenderer()
    const multiDraw = multiHatch.subWorldDraw(
      multiRenderer as never
    ) as unknown as {
      entities: unknown[]
      kind: string
    }
    expect(multiRenderer.area).toHaveBeenCalledTimes(2)
    expect(multiRenderer.group).toHaveBeenCalledTimes(1)
    expect(multiDraw.kind).toBe('group')
    expect(multiDraw.entities).toHaveLength(2)
  })

  it('converts negative-Z hatch boundaries from OCS to WCS before drawing', () => {
    createWorkingDb()
    const hatch = new AcDbHatch()
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.normal = new AcGeVector3d(0, 0, -1)
    hatch.add(createRectLoop(-10, 0, 5, 5))

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn()
    }

    hatch.subWorldDraw(renderer as never)

    const drawnArea = renderer.area.mock.calls[0][0] as AcGeArea2d
    const extents = hatch.geometricExtents
    expect(drawnArea.box.min.x).toBeCloseTo(extents.min.x)
    expect(drawnArea.box.max.x).toBeCloseTo(extents.max.x)
    expect([drawnArea.box.min.x, drawnArea.box.max.x]).toEqual([5, 10])
  })

  it('draws near-+Z full-circle hatches without Illegal Parameters', () => {
    createWorkingDb()
    const hatch = new AcDbHatch()
    hatch.patternName = HATCH_PATTERN_SOLID
    // DWG normals are often not exactly (0,0,1).
    hatch.normal = new AcGeVector3d(
      -1.9124799122417297e-18,
      1.912479912197254e-18,
      1
    )
    hatch.add(
      new AcGeLoop2d([
        new AcGeCircArc2d(
          { x: 10, y: 20 },
          0.3888,
          4.915228842761202,
          4.915228842761206,
          false
        )
      ])
    )

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn()
    }

    expect(() => hatch.subWorldDraw(renderer as never)).not.toThrow()
    expect(renderer.area).toHaveBeenCalledTimes(1)
    const drawnArea = renderer.area.mock.calls[0][0] as AcGeArea2d
    expect(drawnArea.box.min.x).toBeCloseTo(10 - 0.3888, 6)
    expect(drawnArea.box.max.x).toBeCloseTo(10 + 0.3888, 6)
  })

  it('converts negative-Z hatch pattern lines to WCS without mutating the hatch', () => {
    createWorkingDb()
    const hatch = new AcDbHatch()
    hatch.normal = new AcGeVector3d(0, 0, -1)
    hatch.definitionLines.push({
      angle: Math.PI / 6,
      base: { x: -10, y: 2 },
      offset: { x: 0, y: 4 },
      dashLengths: [2, -1]
    })
    hatch.add(createRectLoop(-10, 0, 5, 5))

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn()
    }

    hatch.subWorldDraw(renderer as never)

    const fillType = renderer.subEntityTraits.fillType as {
      patternAngle: number
      definitionLines: Array<{
        angle: number
        base: { x: number; y: number }
        offset: { x: number; y: number }
        dashLengths: number[]
      }>
    }
    expect(fillType.patternAngle).toBe(0)
    expect(fillType.definitionLines[0].angle).toBeCloseTo((5 * Math.PI) / 6)
    expect(fillType.definitionLines[0].base).toMatchObject({ x: 10, y: 2 })
    expect(fillType.definitionLines[0].offset).toMatchObject({ x: 0, y: 4 })
    expect(fillType.definitionLines[0].dashLengths).toEqual([2, -1])
    expect(hatch.definitionLines[0].base).toMatchObject({ x: -10, y: 2 })
  })

  it('reuses and invalidates cached areasFromLoops across draw and mutations', () => {
    const hatch = new AcDbHatch()
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.add(createRectLoop(0, 0, 3, 2))

    expect(hatch.directBatchPrimitive).toBe('area')
    expect(hatch.area).toBeCloseTo(6, 8)
    expect(hatch.directBatchPrimitive).toBe('area')

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn((entities: unknown[]) => ({ kind: 'group', entities }))
    }
    expect(hatch.subWorldDraw(renderer as never)).toMatchObject({
      kind: 'area'
    })
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.group).not.toHaveBeenCalled()

    hatch.add(createRectLoop(5, 0, 2, 2))
    expect(hatch.directBatchPrimitive).toBe(null)

    const multiRenderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn((entities: unknown[]) => ({ kind: 'group', entities }))
    }
    const multiDraw = hatch.subWorldDraw(multiRenderer as never) as unknown as {
      kind: string
      entities: unknown[]
    }
    expect(multiRenderer.area).toHaveBeenCalledTimes(2)
    expect(multiRenderer.group).toHaveBeenCalledTimes(1)
    expect(multiDraw.kind).toBe('group')

    const before = hatch.geometricExtents.clone()
    hatch.transformBy(new AcGeMatrix3d().makeTranslation(10, 0, 0))
    const after = hatch.geometricExtents
    expect(after.min.x).toBeCloseTo(before.min.x + 10, 8)
    expect(after.max.x).toBeCloseTo(before.max.x + 10, 8)
    expect(hatch.directBatchPrimitive).toBe(null)
  })

  it('passes gradient hatch settings to graphics traits', () => {
    const hatch = new AcDbHatch()
    hatch.hatchObjectType = AcDbHatchObjectType.GradientObject
    hatch.gradientName = 'SPHERICAL'
    hatch.gradientAngle = Math.PI / 3
    hatch.gradientShift = 0.2
    hatch.gradientOneColorMode = true
    hatch.shadeTintValue = 0.6
    hatch.gradientStartColor = 0x112233
    hatch.gradientEndColor = 0x445566
    hatch.add(createRectLoop(0, 0, 3, 2))

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn()
    }
    hatch.subWorldDraw(renderer as never)

    expect(renderer.subEntityTraits.fillType).toMatchObject({
      gradient: {
        name: 'SPHERICAL',
        angle: Math.PI / 3,
        shift: 0.2,
        oneColorMode: true,
        shadeTintValue: 0.6,
        startColor: 0x112233,
        endColor: 0x445566
      }
    })
  })

  it('transformBy updates loops, elevation, pattern angle/scale and handles zero-length x-axis', () => {
    const hatch = new AcDbHatch()
    hatch.add(createRectLoop(0, 0, 1, 1))
    hatch.elevation = 2
    hatch.patternAngle = 0.2
    hatch.patternScale = 1.5

    const matrix = new AcGeMatrix3d()
      .makeRotationZ(Math.PI / 2)
      .setPosition(0, 0, 5)
    expect(hatch.transformBy(matrix)).toBe(hatch)
    expect(hatch.elevation).toBeCloseTo(7)
    expect(hatch.patternAngle).toBeCloseTo(0.2 + Math.PI / 2)
    expect(hatch.patternScale).toBeCloseTo(1.5)

    const previousAngle = hatch.patternAngle
    const previousScale = hatch.patternScale
    hatch.transformBy(new AcGeMatrix3d().makeScale(0, 0, 1))
    expect(hatch.patternAngle).toBeCloseTo(previousAngle)
    expect(hatch.patternScale).toBeCloseTo(previousScale)
  })

  it('writes DXF fields for polyline/edge loops and hatch pattern data', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)

    hatch.patternType = AcDbHatchPatternType.Custom
    hatch.patternName = ''
    hatch.patternAngle = Math.PI / 6
    hatch.patternScale = 2.5
    hatch.hatchStyle = AcDbHatchStyle.Outer
    hatch.elevation = 5
    hatch.isSolidFill = false
    hatch.definitionLines.push({
      angle: Math.PI / 4,
      base: { x: 0, y: 0 },
      offset: { x: 1, y: 1 },
      dashLengths: [1, -0.5]
    })

    hatch.add(
      new AcGePolyline2d(
        [
          { x: 0, y: 0, bulge: 0.5 },
          { x: 4, y: 0, bulge: 0 },
          { x: 4, y: 4, bulge: -0.2 },
          { x: 0, y: 4, bulge: 0 }
        ],
        true
      )
    )
    hatch.add(createRectLoop(6, 0, 2, 2))

    const edgeLoop = new AcGeLoop2d([
      new AcGeLine2d({ x: 10, y: 0 }, { x: 12, y: 0 }),
      new AcGeSpline3d(
        [
          { x: 12, y: 0, z: 0 },
          { x: 12.5, y: 1, z: 0 },
          { x: 13.5, y: 1, z: 0 },
          { x: 14, y: 0, z: 0 }
        ],
        [0, 0, 0, 0, 1, 1, 1, 1],
        [1, 1.5, 1, 1],
        3,
        false
      )
    ])
    edgeLoop.add(
      new AcGeCircArc2d({ x: 13, y: 2 }, 1, -Math.PI / 2, Math.PI / 2, false)
    )
    edgeLoop.add(
      new AcGeEllipseArc2d({ x: 11, y: 2, z: 0 }, 1.5, 1, 0, Math.PI, false, 0)
    )
    hatch.add(edgeLoop)

    const filer = new AcDbDxfFiler().setVersion(27)
    expect(hatch.dxfOutFields(filer)).toBe(hatch)

    const dxf = filer.toString()
    expect(dxf).toContain('100\nAcDbHatch\n')
    expect(dxf).toContain('\n2\nUSER\n')
    expect(dxf).toContain('\n70\n0\n')
    expect(dxf).toContain('\n91\n3\n')
    expect(dxf).toContain('\n72\n4\n')
    expect(dxf).toContain('\n94\n3\n')
    expect(dxf).toContain('\n95\n8\n')
    expect(dxf).toContain('\n96\n4\n')
    expect(dxf).toContain('\n75\n1\n')
    expect(dxf).toContain('\n76\n2\n')
    expect(dxf).toContain('\n52\n')
    expect(dxf).toContain('\n41\n2.5\n')
    expect(dxf).toContain('\n78\n1\n')
    // Pattern line base/offset use codes 43/44 and 45/46 (not 43/53, 45/55).
    expect(dxf).toContain('\n53\n45\n43\n0\n44\n0\n45\n1\n46\n1\n79\n2\n')
    expect(dxf).toContain('\n79\n2\n')
    expect(dxf).toContain('\n98\n0\n')
  })

  it('writes SOLID fallback when solid fill is enabled and patternName is empty', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    hatch.patternName = ''
    hatch.isSolidFill = true
    hatch.add(createRectLoop(0, 0, 1, 1))

    const filer = new AcDbDxfFiler()
    hatch.dxfOutFields(filer)
    const dxf = filer.toString()

    expect(dxf).toContain('\n2\nSOLID\n')
    expect(dxf).toContain('\n70\n1\n')
  })

  it('writes a 360-degree span for full-circle arc boundary edges', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.isSolidFill = true

    // A full-circle arc edge (0..2π) collapses to start == end under
    // AcGeCircArc2d's angle normalization. dxfOut must restore the 0°..360°
    // span: writing both angles verbatim produces a degenerate zero-length
    // arc, and strict DXF readers (ezdxf, AutoCAD) then treat the boundary
    // as open and silently drop the fill.
    hatch.add(
      new AcGeLoop2d([
        new AcGeCircArc2d({ x: 5, y: 5 }, 3, 0, Math.PI * 2, false)
      ])
    )
    // A genuine partial arc right next to it must stay untouched.
    hatch.add(
      new AcGeLoop2d([
        new AcGeCircArc2d({ x: 20, y: 5 }, 3, 0, Math.PI / 2, false),
        new AcGeLine2d({ x: 23, y: 5 }, { x: 20, y: 5 }),
        new AcGeLine2d({ x: 20, y: 5 }, { x: 20, y: 8 })
      ])
    )

    const filer = new AcDbDxfFiler()
    hatch.dxfOutFields(filer)
    const dxf = filer.toString()

    expect(dxf).toContain('\n72\n2\n')
    expect(dxf).toContain('\n50\n0\n51\n360\n')
    expect(dxf).toContain('\n50\n0\n51\n90\n')
  })

  it('writes a 360-degree span for full-ellipse arc boundary edges', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.isSolidFill = true

    // Constructor full-ellipse (0..2π) keeps end=TAU, but closed is still
    // true because deltaAngle normalizes to 0 — dxfOut must emit 0°..360°.
    hatch.add(
      new AcGeLoop2d([
        new AcGeEllipseArc2d({ x: 5, y: 5 }, 4, 2, 0, Math.PI * 2, false, 0)
      ])
    )

    // Collapsed closed edge (start ≡ end after normalize/transform): without
    // the span restore this would write a degenerate 45°..45° edge.
    const collapsed = new AcGeEllipseArc2d(
      { x: 20, y: 5 },
      4,
      2,
      0,
      Math.PI / 2,
      false,
      0
    )
    collapsed.startAngle = Math.PI / 4
    collapsed.endAngle = Math.PI / 4
    expect(collapsed.closed).toBe(true)
    hatch.add(new AcGeLoop2d([collapsed]))

    // DWG float noise on a full-ellipse edge (start≈end) must still restore
    // a 360° span via the tolerant closed check.
    const noisyFull = new AcGeEllipseArc2d(
      { x: 50, y: 5 },
      4,
      2,
      4.915228842761202,
      4.915228842761206,
      false,
      0
    )
    expect(noisyFull.closed).toBe(true)
    hatch.add(new AcGeLoop2d([noisyFull]))

    // Genuine partial ellipse must stay untouched.
    hatch.add(
      new AcGeLoop2d([
        new AcGeEllipseArc2d({ x: 35, y: 5 }, 4, 2, 0, Math.PI / 2, false, 0)
      ])
    )

    const filer = new AcDbDxfFiler()
    hatch.dxfOutFields(filer)
    const dxf = filer.toString()

    expect(dxf).toContain('\n72\n3\n')
    expect(dxf).toContain('\n50\n0\n51\n360\n')
    expect(dxf).toContain('\n50\n0\n51\n90\n')
    // Collapsed closed edge: start° + 360°. Allow float noise on the end angle
    // (e.g. 404.999… from π/4 + 2π → degrees).
    const collapsedAngles = dxf.match(/\n50\n45\n51\n([^\n]+)\n/)
    expect(collapsedAngles).not.toBeNull()
    expect(Number(collapsedAngles![1])).toBeCloseTo(405, 6)
    // Noisy full ellipse: restore start°..(start°+360°) rather than a
    // degenerate near-zero sweep.
    const noisyStartDeg = (noisyFull.startAngle * 180) / Math.PI
    const anglePairs = [...dxf.matchAll(/\n50\n([^\n]+)\n51\n([^\n]+)\n/g)]
    const noisyPair = anglePairs.find(
      ([, start, end]) =>
        Math.abs(Number(start) - noisyStartDeg) < 1e-6 &&
        Math.abs(Number(end) - (noisyStartDeg + 360)) < 1e-4
    )
    expect(noisyPair).toBeDefined()
  })

  it('dxfInFields reads gradient colors, name, angle (radians), and tint', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)

    const dxf = [
      '0',
      'HATCH',
      '5',
      '1A',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbHatch',
      '10',
      '0.0',
      '20',
      '0.0',
      '30',
      '0.0',
      '2',
      'SOLID',
      '70',
      '1',
      '71',
      '0',
      '91',
      '1',
      '92',
      '2',
      '72',
      '0',
      '73',
      '1',
      '93',
      '4',
      '10',
      '0.0',
      '20',
      '0.0',
      '10',
      '10.0',
      '20',
      '0.0',
      '10',
      '10.0',
      '20',
      '5.0',
      '10',
      '0.0',
      '20',
      '5.0',
      '97',
      '0',
      '75',
      '0',
      '76',
      '1',
      '98',
      '0',
      '450',
      '1',
      '451',
      '0',
      '460',
      '1.5707963267948966',
      '461',
      '0.25',
      '452',
      '0',
      '462',
      '0.0',
      '453',
      '2',
      '463',
      '0.0',
      '63',
      '5',
      '421',
      '255',
      '463',
      '1.0',
      '63',
      '2',
      '421',
      '16776960',
      '470',
      'LINEAR',
      '0',
      'ENDSEC'
    ].join('\n')

    const filer = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(filer.readItem()?.value).toBe('HATCH')
    hatch.dxfIn(filer)

    expect(hatch.hatchObjectType).toBe(AcDbHatchObjectType.GradientObject)
    expect(hatch.isGradient).toBe(true)
    expect(hatch.gradientName).toBe('LINEAR')
    expect(hatch.gradientAngle).toBeCloseTo(Math.PI / 2)
    expect(hatch.gradientShift).toBeCloseTo(0.25)
    expect(hatch.gradientOneColorMode).toBe(false)
    expect(hatch.gradientStartColor).toBe(255)
    expect(hatch.gradientEndColor).toBe(16776960)
  })

  it('dxfOutFields writes gradient colors and round-trips through dxfInFields', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    hatch.isSolidFill = true
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.hatchObjectType = AcDbHatchObjectType.GradientObject
    hatch.gradientName = 'CYLINDER'
    hatch.gradientAngle = Math.PI / 3
    hatch.gradientShift = 0.4
    hatch.gradientOneColorMode = false
    hatch.shadeTintValue = 0.1
    hatch.gradientStartColor = 0x0000ff
    hatch.gradientEndColor = 0xffff00
    hatch.add(createRectLoop(0, 0, 2, 1))

    const outFiler = new AcDbDxfFiler().setVersion(27)
    hatch.dxfOutFields(outFiler)
    const body = outFiler.toString()

    expect(body).toContain('\n450\n1\n')
    expect(body).toContain('\n421\n255\n')
    expect(body).toContain('\n421\n16776960\n')
    expect(body).toContain('\n470\nCYLINDER\n')
    // Group 460 must be radians, not degrees.
    expect(body).toMatch(/\n460\n1\.047\d*\n/)

    const dxf = ['0', 'HATCH', '5', '2B', body, '0', 'ENDSEC'].join('\n')
    const roundTrip = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(roundTrip)
    const inFiler = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(inFiler.readItem()?.value).toBe('HATCH')
    roundTrip.dxfIn(inFiler)

    expect(roundTrip.gradientName).toBe('CYLINDER')
    expect(roundTrip.gradientAngle).toBeCloseTo(Math.PI / 3)
    expect(roundTrip.gradientShift).toBeCloseTo(0.4)
    expect(roundTrip.gradientStartColor).toBe(0x0000ff)
    expect(roundTrip.gradientEndColor).toBe(0xffff00)
  })

  it('clone creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbHatch())
  })

  it('computes area with holes', () => {
    const hatch = new AcDbHatch()
    hatch.add(createRectLoop(0, 0, 10, 10))
    hatch.add(createRectLoop(2, 2, 6, 6))
    expect(hatch.area).toBeCloseTo(64, 8)
  })

  it('fills nested islands according to hatchStyle (AutoCAD code 75)', () => {
    const hatch = new AcDbHatch()
    // Outer 30×30, island 20×20, nested island 10×10 (areas 900/400/100).
    hatch.add(createRectLoop(0, 0, 30, 30))
    hatch.add(createRectLoop(5, 5, 20, 20))
    hatch.add(createRectLoop(10, 10, 10, 10))

    // Normal: odd parity — outer ring plus the innermost island.
    hatch.hatchStyle = AcDbHatchStyle.Normal
    expect(hatch.area).toBeCloseTo(600, 8)

    // Outer: outermost area only — the nested island stays empty.
    hatch.hatchStyle = AcDbHatchStyle.Outer
    expect(hatch.area).toBeCloseTo(500, 8)

    // Ignore: hatch through all islands.
    hatch.hatchStyle = AcDbHatchStyle.Ignore
    expect(hatch.area).toBeCloseTo(900, 8)

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn((entities: unknown[]) => ({ kind: 'group', entities }))
    }
    hatch.subWorldDraw(renderer as never)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(
      (renderer.area.mock.calls[0][0] as { loops: unknown[] }).loops
    ).toHaveLength(1)

    // Switching back after a draw must not reuse the cached Ignore areas.
    hatch.hatchStyle = AcDbHatchStyle.Normal
    expect(hatch.area).toBeCloseTo(600, 8)
  })

  it('keeps External counters under Ignore hatch style', () => {
    // Solid glyph hatches (title-block logos) store every contour, including
    // counters, with DXF 92 bit 0 (External) and style Ignore. Those contours
    // are boundaries, not islands, so the counters stay open. Unmarked inner
    // loops are still filled through — see the island-style test above.
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    hatch.isSolidFill = true
    hatch.hatchStyle = AcDbHatchStyle.Ignore
    hatch.add(createRectLoop(0, 0, 30, 30), 1)
    hatch.add(createRectLoop(4, 4, 8, 8), 1)
    hatch.add(createRectLoop(18, 6, 6, 10), 1)
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    expect(hatch.area).toBeCloseTo(776, 8)

    const renderer = {
      subEntityTraits: {} as Record<string, unknown>,
      area: jest.fn((area: unknown) => ({ kind: 'area', area })),
      group: jest.fn((entities: unknown[]) => ({ kind: 'group', entities }))
    }
    hatch.subWorldDraw(renderer as never)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(
      (renderer.area.mock.calls[0][0] as { loops: unknown[] }).loops
    ).toHaveLength(3)

    const outFiler = new AcDbDxfFiler()
    hatch.dxfOutFields(outFiler)
    const body = outFiler.toString()
    // Polyline bit (2) plus External (1), once per contour.
    expect(body.match(/\n92\n3\n/g)).toHaveLength(3)

    const roundTrip = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(roundTrip)
    const dxf = ['0', 'HATCH', '5', '2C', body, '0', 'ENDSEC'].join('\n')
    const inFiler = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(inFiler.readItem()?.value).toBe('HATCH')
    roundTrip.dxfIn(inFiler)
    expect(roundTrip.hatchStyle).toBe(AcDbHatchStyle.Ignore)
    expect(roundTrip.area).toBeCloseTo(776, 8)
    expect(roundTrip.clone().area).toBeCloseTo(776, 8)
  })

  it('fills a contour nested inside an External counter under Ignore', () => {
    // 30×30 outer, 20×20 counter, 10×10 contour inside the counter
    // (areas 900/400/100). All three are stored External boundaries, so
    // Ignore keeps odd parity among them instead of painting the inner
    // contour shut.
    const hatch = new AcDbHatch()
    hatch.isSolidFill = true
    hatch.hatchStyle = AcDbHatchStyle.Ignore
    hatch.add(createRectLoop(0, 0, 30, 30), 1)
    hatch.add(createRectLoop(5, 5, 20, 20), 1)
    hatch.add(createRectLoop(10, 10, 10, 10), 1)
    expect(hatch.area).toBeCloseTo(600, 8)
  })

  it('fills through an unmarked island under Ignore when the outer loop is External', () => {
    const hatch = new AcDbHatch()
    hatch.hatchStyle = AcDbHatchStyle.Ignore
    hatch.add(createRectLoop(0, 0, 30, 30), 1)
    hatch.add(createRectLoop(5, 5, 20, 20))
    expect(hatch.area).toBeCloseTo(900, 8)
  })

  it('returns boundary grip points for non-associative hatches', () => {
    const hatch = new AcDbHatch()
    hatch.associative = false
    hatch.add(createRectLoop(0, 0, 10, 5))

    const grips = hatch.subGetGripPoints()

    expect(grips).toHaveLength(4)
    expect(grips[0]).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(grips[1]).toMatchObject({ x: 10, y: 0, z: 0 })
    expect(grips[2]).toMatchObject({ x: 10, y: 5, z: 0 })
    expect(grips[3]).toMatchObject({ x: 0, y: 5, z: 0 })
  })

  it('exposes and moves grips in WCS for a non-Z normal', () => {
    const hatch = new AcDbHatch()
    hatch.associative = false
    hatch.normal = { x: 0, y: 1, z: 0 }
    hatch.elevation = 7
    hatch.add(createRectLoop(0, 0, 10, 5))

    // OCS (10,0,7) with Ax = (-1,0,0), Ay = (0,0,1), Az = (0,1,0)
    const grip = hatch.subGetGripPoints()[1]
    expect(grip.x).toBeCloseTo(-10, 8)
    expect(grip.y).toBeCloseTo(7, 8)
    expect(grip.z).toBeCloseTo(0, 8)

    // WCS offset (-2,0,3) lies in the hatch plane: OCS (2,3,0)
    hatch.subMoveGripPointsAt([1], { x: -2, y: 0, z: 3 })
    const moved = hatch.subGetGripPoints()[1]
    expect(moved.x).toBeCloseTo(-12, 8)
    expect(moved.y).toBeCloseTo(7, 8)
    expect(moved.z).toBeCloseTo(3, 8)
  })

  it('returns no grip points for associative hatches', () => {
    const hatch = new AcDbHatch()
    hatch.associative = true
    hatch.add(createRectLoop(0, 0, 10, 5))

    expect(hatch.subGetGripPoints()).toEqual([])
  })

  it('dxfOutFields writes path source soft-pointers (97/330) for associative hatches', () => {
    const db = createWorkingDb()
    const boundary = new AcDbPolyline()
    boundary.closed = true
    ;[
      new AcGePoint2d(0, 0),
      new AcGePoint2d(10, 0),
      new AcGePoint2d(10, 5),
      new AcGePoint2d(0, 5)
    ].forEach((p, i) => boundary.addVertexAt(i, p))
    db.tables.blockTable.modelSpace.appendEntity(boundary)

    const hatch = new AcDbHatch()
    hatch.associative = true
    hatch.isSolidFill = true
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.add(createRectLoop(0, 0, 10, 5))
    hatch.setPathSourceIds(0, [boundary.objectId])
    db.tables.blockTable.modelSpace.appendEntity(hatch)

    const filer = new AcDbDxfFiler()
    hatch.dxfOutFields(filer)
    const body = filer.toString()

    expect(body).toMatch(/\n71\n\s*1\n/)
    expect(body).toMatch(/\n97\n\s*1\n/)
    expect(body).toContain(`\n330\n${boundary.objectId}\n`)
  })

  it('dxfInFields reads path source soft-pointers (97/330)', () => {
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)

    const dxf = [
      '0',
      'HATCH',
      '5',
      'A1',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbHatch',
      '10',
      '0.0',
      '20',
      '0.0',
      '30',
      '0.0',
      '2',
      'SOLID',
      '70',
      '1',
      '71',
      '1',
      '91',
      '1',
      '92',
      '2',
      '72',
      '0',
      '73',
      '1',
      '93',
      '4',
      '10',
      '0',
      '20',
      '0',
      '10',
      '10',
      '20',
      '0',
      '10',
      '10',
      '20',
      '5',
      '10',
      '0',
      '20',
      '5',
      '97',
      '2',
      '330',
      '4000',
      '330',
      '4001',
      '75',
      '0',
      '76',
      '1',
      '0',
      'ENDSEC'
    ].join('\n')

    const filer = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(filer.readItem()?.value).toBe('HATCH')
    hatch.dxfIn(filer)

    expect(hatch.associative).toBe(true)
    expect(hatch.loops).toHaveLength(1)
    expect(hatch.pathSourceIds(0)).toEqual(['4000', '4001'])
  })

  it('rebuilds loops from associative boundary sources when the boundary moves', async () => {
    const db = createWorkingDb()
    const boundary = new AcDbPolyline()
    boundary.closed = true
    ;[
      new AcGePoint2d(0, 0),
      new AcGePoint2d(10, 0),
      new AcGePoint2d(10, 10),
      new AcGePoint2d(0, 10)
    ].forEach((p, i) => boundary.addVertexAt(i, p))
    db.tables.blockTable.modelSpace.appendEntity(boundary)

    const hatch = new AcDbHatch()
    hatch.associative = true
    hatch.isSolidFill = true
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.add(createRectLoop(0, 0, 10, 10))
    hatch.setPathSourceIds(0, [boundary.objectId])
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    db.hatchAssociationIndex.refresh(hatch)

    expect(hatch.area).toBeCloseTo(100, 5)

    db.runDatabaseEdit('move-boundary', () => {
      const poly = db.openEntityForWrite(boundary.objectId) as AcDbPolyline
      poly.setPointAt(2, new AcGePoint2d(20, 10))
      poly.setPointAt(1, new AcGePoint2d(20, 0))
    })
    // Association rebuild is deferred past commit dispatch.
    await Promise.resolve()

    const rebuilt = db.getObjectById(hatch.objectId) as AcDbHatch
    expect(rebuilt.associative).toBe(true)
    expect(rebuilt.area).toBeCloseTo(200, 4)
  })

  it('disassociates when the last source boundary is erased', async () => {
    const db = createWorkingDb()
    const boundary = new AcDbPolyline()
    boundary.closed = true
    ;[
      new AcGePoint2d(0, 0),
      new AcGePoint2d(4, 0),
      new AcGePoint2d(4, 4),
      new AcGePoint2d(0, 4)
    ].forEach((p, i) => boundary.addVertexAt(i, p))
    db.tables.blockTable.modelSpace.appendEntity(boundary)

    const hatch = new AcDbHatch()
    hatch.associative = true
    hatch.isSolidFill = true
    hatch.patternName = HATCH_PATTERN_SOLID
    hatch.add(createRectLoop(0, 0, 4, 4))
    hatch.setPathSourceIds(0, [boundary.objectId])
    db.tables.blockTable.modelSpace.appendEntity(hatch)
    db.hatchAssociationIndex.refresh(hatch)

    const areaBefore = hatch.area
    db.runDatabaseEdit('erase-boundary', () => {
      const poly = db.openEntityForWrite(boundary.objectId) as AcDbPolyline
      poly.erase()
    })
    await Promise.resolve()

    const after = db.getObjectById(hatch.objectId) as AcDbHatch
    expect(after.associative).toBe(false)
    expect(after.pathSourceIds(0)).toEqual([])
    expect(after.area).toBeCloseTo(areaBefore, 5)
  })

  it('dxfInFields keeps single-spline paths when fit-count and source-count are both 0', () => {
    // LOGO hatches use edge paths with one spline each, terminated by
    // `97=0` (fit count) then `97=0` (source boundary objects). The native
    // reader must not treat the first 97 as ending the path.
    const db = createWorkingDb()
    const hatch = new AcDbHatch()
    db.tables.blockTable.modelSpace.appendEntity(hatch)

    const dxf = [
      '0',
      'HATCH',
      '5',
      '35B',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbHatch',
      '10',
      '0.0',
      '20',
      '0.0',
      '30',
      '0.0',
      '2',
      'SOLID',
      '70',
      '1',
      '71',
      '0',
      '91',
      '2',
      // Path 1: single closed-ish cubic spline, 0 fit points
      '92',
      '0',
      '93',
      '1',
      '72',
      '4',
      '94',
      '3',
      '73',
      '0',
      '74',
      '1',
      '95',
      '8',
      '96',
      '4',
      '40',
      '0',
      '40',
      '0',
      '40',
      '0',
      '40',
      '0',
      '40',
      '1',
      '40',
      '1',
      '40',
      '1',
      '40',
      '1',
      '10',
      '0',
      '20',
      '0',
      '10',
      '1',
      '20',
      '0',
      '10',
      '1',
      '20',
      '1',
      '10',
      '0',
      '20',
      '1',
      '97',
      '0',
      '97',
      '0',
      // Path 2: another single spline (must not drop path 1 when seeing 92)
      '92',
      '0',
      '93',
      '1',
      '72',
      '4',
      '94',
      '3',
      '73',
      '0',
      '74',
      '1',
      '95',
      '8',
      '96',
      '4',
      '40',
      '0',
      '40',
      '0',
      '40',
      '0',
      '40',
      '0',
      '40',
      '1',
      '40',
      '1',
      '40',
      '1',
      '40',
      '1',
      '10',
      '2',
      '20',
      '2',
      '10',
      '3',
      '20',
      '2',
      '10',
      '3',
      '20',
      '3',
      '10',
      '2',
      '20',
      '3',
      '97',
      '0',
      '97',
      '0',
      '75',
      '0',
      '76',
      '1',
      '0',
      'ENDSEC'
    ].join('\n')

    const filer = AcDbDxfFiler.fromString(dxf, { database: db })
    expect(filer.readItem()?.value).toBe('HATCH')
    hatch.dxfIn(filer)

    expect(hatch.associative).toBe(false)
    expect(hatch.isSolidFill).toBe(true)
    expect(hatch.area).toBeGreaterThan(0)
    expect(hatch.geometricExtents.isEmpty()).toBe(false)

    // Two single-spline paths must both survive the dual group-97 trailer.
    // Before the fix, path 1 was dropped when the next `92` arrived.
    const out = new AcDbDxfFiler()
    hatch.dxfOutFields(out)
    expect(out.toString()).toContain('\n91\n2\n')
  })

  describe('pattern definition line offsets', () => {
    /**
     * Distance between neighbouring pattern lines. DXF group codes 45/46 (and
     * every renderer) treat `offset` as a world-space vector, so the spacing
     * is its component perpendicular to the line direction.
     */
    const perpendicularSpacing = (line: {
      angle: number
      offset: { x: number; y: number }
    }) =>
      -Math.sin(line.angle) * line.offset.x +
      Math.cos(line.angle) * line.offset.y

    const ansi31Dxf = [
      '0',
      'HATCH',
      '5',
      '173',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbHatch',
      '10',
      '0.0',
      '20',
      '0.0',
      '30',
      '0.0',
      '210',
      '0.0',
      '220',
      '0.0',
      '230',
      '1.0',
      '2',
      'ANSI31',
      '70',
      '0',
      '71',
      '0',
      '91',
      '1',
      '92',
      '2',
      '72',
      '0',
      '73',
      '1',
      '93',
      '4',
      '10',
      '0.0',
      '20',
      '0.0',
      '10',
      '10.0',
      '20',
      '0.0',
      '10',
      '10.0',
      '20',
      '10.0',
      '10',
      '0.0',
      '20',
      '10.0',
      '97',
      '0',
      '75',
      '0',
      '76',
      '1',
      '52',
      '0.0',
      '41',
      '1.0',
      '77',
      '0',
      '78',
      '1',
      '53',
      '45.0',
      '43',
      '0.0',
      '44',
      '0.0',
      '45',
      '-1.122532015133644',
      '46',
      '1.122532015133644',
      '79',
      '0',
      '98',
      '0',
      '0',
      'ENDSEC'
    ].join('\n')

    it('stores predefined PAT offsets as world-space vectors', () => {
      createWorkingDb()
      const hatch = new AcDbHatch()
      hatch.patternName = 'ANSI31'

      const [line] = hatch.definitionLines
      // acadiso.pat ANSI31: 45, 0,0, 0,3.175 (delta in line-local space).
      expect(line.offset.x).toBeCloseTo(-3.175 * Math.SQRT1_2)
      expect(line.offset.y).toBeCloseTo(3.175 * Math.SQRT1_2)
      expect(perpendicularSpacing(line)).toBeCloseTo(3.175)
    })

    it('reads only the explicit DXF definition lines of a predefined hatch', () => {
      const db = createWorkingDb()
      const hatch = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(hatch)

      const filer = AcDbDxfFiler.fromString(ansi31Dxf, { database: db })
      expect(filer.readItem()?.value).toBe('HATCH')
      hatch.dxfIn(filer)

      expect(hatch.patternName).toBe('ANSI31')
      expect(hatch.definitionLines).toHaveLength(1)
      expect(hatch.definitionLines[0].angle).toBeCloseTo(Math.PI / 4)
      expect(hatch.definitionLines[0].offset.x).toBeCloseTo(-1.122532015133644)
      expect(hatch.definitionLines[0].offset.y).toBeCloseTo(1.122532015133644)
      expect(perpendicularSpacing(hatch.definitionLines[0])).toBeCloseTo(1.5875)

      // Explicit DXF lines already carry rotation and scale, and stay put
      // when drawn.
      const renderer = {
        subEntityTraits: {} as Record<string, unknown>,
        area: jest.fn((area: unknown) => ({ kind: 'area', area })),
        group: jest.fn()
      }
      hatch.subWorldDraw(renderer as never)
      const fillType = renderer.subEntityTraits.fillType as {
        patternAngle: number
        definitionLines: unknown[]
      }
      expect(fillType.patternAngle).toBe(0)
      expect(fillType.definitionLines).toHaveLength(1)
      expect(hatch.definitionLines).toHaveLength(1)
    })

    it('writes auto-generated lines with pattern rotation baked in', () => {
      const db = createWorkingDb()
      const hatch = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(hatch)
      hatch.patternName = 'ANSI31'
      hatch.patternScale = 2
      hatch.patternAngle = Math.PI / 4
      hatch.add(createRectLoop(0, 0, 10, 10))

      const out = new AcDbDxfFiler().setVersion(27)
      hatch.dxfOutFields(out)
      const dxf = ['0', 'HATCH', '5', '2C', out.toString(), '0', 'ENDSEC'].join(
        '\n'
      )
      const reread = new AcDbHatch()
      db.tables.blockTable.modelSpace.appendEntity(reread)
      const inFiler = AcDbDxfFiler.fromString(dxf, { database: db })
      expect(inFiler.readItem()?.value).toBe('HATCH')
      reread.dxfIn(inFiler)

      expect(reread.definitionLines).toHaveLength(1)
      const [line] = reread.definitionLines
      // ANSI31 at 45° plus a 45° hatch angle is a vertical-ish 90° family.
      expect(line.angle).toBeCloseTo(Math.PI / 2)
      expect(perpendicularSpacing(line)).toBeCloseTo(3.175 * 2)
    })
  })

  describe('HATCHBACKGROUNDCOLOR XData', () => {
    it('applies packed CMC background colour from imported XData', () => {
      createWorkingDb()
      const hatch = new AcDbHatch()
      // Same packing AutoCAD writes for ACI 40 (0xC3000028).
      const packed = ((0xc3 << 24) | 40) >>> 0
      hatch.setImportedXData([
        {
          code: AcDbDxfCode.ExtendedDataRegAppName,
          value: HATCH_BACKGROUND_COLOR_APP
        },
        { code: AcDbDxfCode.ExtendedDataInteger32, value: packed >> 0 },
        { code: AcDbDxfCode.ExtendedDataAsciiString, value: '' },
        { code: AcDbDxfCode.ExtendedDataAsciiString, value: '' }
      ])

      expect(hatch.backgroundColor).toBeInstanceOf(AcCmColor)
      expect(hatch.backgroundColor?.colorIndex).toBe(40)
    })

    it('writes HATCHBACKGROUNDCOLOR XData when backgroundColor is set', () => {
      createWorkingDb()
      const hatch = new AcDbHatch()
      const color = new AcCmColor()
      color.colorIndex = 40
      hatch.backgroundColor = color

      const values = [...hatch.iterateXData(HATCH_BACKGROUND_COLOR_APP)]
      expect(
        values.some(v => v.code === AcDbDxfCode.ExtendedDataInteger32)
      ).toBe(true)
      const encoded = values.find(
        v => v.code === AcDbDxfCode.ExtendedDataInteger32
      )?.value
      expect(encoded).toBe(acdbEncodeMLeaderStyleRawColor(color))
    })

    it('clears background colour when HATCHBACKGROUNDCOLOR XData is removed', () => {
      createWorkingDb()
      const hatch = new AcDbHatch()
      const color = new AcCmColor()
      color.colorIndex = 40
      hatch.backgroundColor = color
      expect(hatch.backgroundColor?.colorIndex).toBe(40)

      hatch.removeXData(HATCH_BACKGROUND_COLOR_APP)
      expect(hatch.backgroundColor).toBeUndefined()
    })
  })
})
