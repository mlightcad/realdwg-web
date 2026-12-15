import { AcGePoint2d, AcGePoint3d } from '@mlightcad/geometry-engine'

import { acdbHostApplicationServices, AcDbDxfFiler } from '../src/base'
import { AcDbDatabase } from '../src/database'
import { AcDbWipeout } from '../src/entity'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

const createWorkingDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

describe('AcDbWipeout', () => {
  it('exposes static and DXF type names', () => {
    const wipeout = new AcDbWipeout()

    expect(AcDbWipeout.typeName).toBe('Wipeout')
    expect(wipeout.dxfTypeName).toBe('WIPEOUT')
  })

  const createWipeoutRenderer = () => {
    const fill = { id: 'wipeout-fill' }
    const outline = { id: 'wipeout-outline' }
    const grouped = { id: 'wipeout-group' }
    const traits = { isBackgroundFill: false }
    const renderer = {
      subEntityTraits: traits,
      area: jest.fn(() => fill),
      lines: jest.fn(() => outline),
      group: jest.fn(entities => {
        void entities
        return grouped
      })
    }
    return { renderer, traits, fill, outline, grouped }
  }

  it('draws an area from the rectangular boundary path when not clipped', () => {
    const wipeout = new AcDbWipeout()
    wipeout.position = new AcGePoint3d(10, 20, 3)
    wipeout.width = 4
    wipeout.height = 3

    const { renderer, traits, grouped } = createWipeoutRenderer()
    let backgroundFillWhileArea = false
    renderer.area.mockImplementation(() => {
      backgroundFillWhileArea = traits.isBackgroundFill
      return { id: 'wipeout-fill' }
    })

    const result = wipeout.subWorldDraw(renderer as never)
    const areaArg = (renderer.area as jest.Mock).mock.calls[0][0] as {
      loops: Array<{
        getPoints: (numPoints: number) => Array<{ x: number; y: number }>
      }>
    }
    const boundary = areaArg.loops[0].getPoints(4)

    expect(result).toBe(grouped)
    expect(backgroundFillWhileArea).toBe(true)
    // Frame stroke must not stay on the canvas-background material.
    expect(traits.isBackgroundFill).toBe(false)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.group).toHaveBeenCalledWith([
      { id: 'wipeout-fill' },
      { id: 'wipeout-outline' }
    ])
    // Closed polyline: 4 corners (+ getPoints may append the start again).
    expect(boundary.length).toBeGreaterThanOrEqual(4)
    expect(boundary[0]).toMatchObject({ x: 10, y: 20 })
    expect(boundary[1]).toMatchObject({ x: 14, y: 20 })
    expect(boundary[2]).toMatchObject({ x: 14, y: 23 })
    expect(boundary[3]).toMatchObject({ x: 10, y: 23 })
    const outline = (renderer.lines as jest.Mock).mock.calls[0][0] as Array<{
      x: number
      y: number
    }>
    expect(outline).toHaveLength(5)
    expect(outline[4]).toMatchObject({ x: 10, y: 20 })
  })

  it('draws an area from clip boundary vertices when clipped', () => {
    const wipeout = new AcDbWipeout()
    wipeout.position = new AcGePoint3d(100, 200, 0)
    wipeout.width = 10
    wipeout.height = 20
    wipeout.isClipped = true
    wipeout.clipBoundary = [
      new AcGePoint2d(2, 3),
      new AcGePoint2d(4, 3),
      new AcGePoint2d(4, 5),
      new AcGePoint2d(2, 5)
    ]

    const { renderer, traits } = createWipeoutRenderer()
    let backgroundFillWhileArea = false
    renderer.area.mockImplementation(() => {
      backgroundFillWhileArea = traits.isBackgroundFill
      return { id: 'wipeout-fill' }
    })

    wipeout.subWorldDraw(renderer as never)
    const areaArg = (renderer.area as jest.Mock).mock.calls[0][0] as {
      loops: Array<{
        getPoints: (numPoints: number) => Array<{ x: number; y: number }>
      }>
    }
    const boundary = areaArg.loops[0].getPoints(4)

    expect(backgroundFillWhileArea).toBe(true)
    expect(traits.isBackgroundFill).toBe(false)
    expect(boundary.length).toBeGreaterThanOrEqual(4)
    expect(boundary[0]).toMatchObject({ x: 100, y: 200 })
    expect(boundary[1]).toMatchObject({ x: 120, y: 200 })
    expect(boundary[2]).toMatchObject({ x: 120, y: 240 })
    expect(boundary[3]).toMatchObject({ x: 100, y: 240 })
  })

  it('uses a 3-point polygonal clip as a triangle (LibreDWG wipeouts)', () => {
    // makeall-plus.dwg handle B95: triangular wipeout with no closing vertex.
    const wipeout = new AcDbWipeout()
    wipeout.position = new AcGePoint3d(45.28395441578762, 27.196528303833517, 0)
    wipeout.width = 5.14636907518252
    wipeout.height = 5.14636907518252
    wipeout.isClipped = true
    wipeout.clipBoundary = [
      new AcGePoint2d(0.2364270132661681, 0.5),
      new AcGePoint2d(-0.5, 0.09509130560273071),
      new AcGePoint2d(0.31621036784813583, -0.5)
    ]

    const { renderer } = createWipeoutRenderer()
    wipeout.subWorldDraw(renderer as never)

    const areaArg = (renderer.area as jest.Mock).mock.calls[0][0] as {
      loops: Array<{
        getPoints: (numPoints: number) => Array<{ x: number; y: number }>
        closed: boolean
      }>
    }
    const loop = areaArg.loops[0]
    const boundary = loop.getPoints(3)
    const outline = (renderer.lines as jest.Mock).mock.calls[0][0] as Array<{
      x: number
      y: number
    }>

    expect(loop.closed).toBe(true)
    expect(boundary.length).toBeGreaterThanOrEqual(3)
    // Must not fall back to the axis-aligned image rectangle.
    expect(boundary[0].x).not.toBeCloseTo(wipeout.position.x, 5)
    expect(boundary[0].x).toBeCloseTo(49.07387962298965, 5)
    expect(boundary[0].y).toBeCloseTo(32.34289737901604, 5)
    expect(boundary[1].x).toBeCloseTo(45.28395441578762, 5)
    expect(boundary[1].y).toBeCloseTo(30.2590877958974, 5)
    expect(boundary[2].x).toBeCloseTo(49.48447421172462, 5)
    expect(boundary[2].y).toBeCloseTo(27.196528303833517, 5)
    expect(outline).toHaveLength(4)
    expect(outline[3].x).toBeCloseTo(outline[0].x, 5)
    expect(outline[3].y).toBeCloseTo(outline[0].y, 5)
  })

  it('resets the fill type to solid so a previous hatch pattern does not leak', () => {
    const wipeout = new AcDbWipeout()
    wipeout.position = new AcGePoint3d(0, 0, 0)
    wipeout.width = 560
    wipeout.height = 2100

    // Traits as a previously drawn patterned hatch (ANSI38) leaves them.
    const traits = {
      isBackgroundFill: false,
      fillType: {
        solidFill: false,
        patternAngle: Math.PI,
        definitionLines: [
          {
            angle: Math.PI / 4,
            base: { x: 0, y: 0 },
            offset: { x: -0.4419, y: 0.4419 },
            dashLengths: []
          }
        ]
      }
    }
    let fillTypeAtDraw: unknown
    const renderer = {
      subEntityTraits: traits,
      area: jest.fn(() => {
        fillTypeAtDraw = JSON.parse(JSON.stringify(traits.fillType))
        return 'ok'
      }),
      lines: jest.fn(() => 'outline'),
      group: jest.fn((entities: unknown[]) => entities)
    }

    const previousFillType = JSON.parse(JSON.stringify(traits.fillType))
    wipeout.subWorldDraw(renderer as never)

    expect(fillTypeAtDraw).toEqual({
      solidFill: true,
      patternAngle: 0,
      definitionLines: []
    })
    // Solid fill must not leak onto the frame stroke or the next entity.
    expect(traits.fillType).toEqual(previousFillType)
    expect(traits.isBackgroundFill).toBe(false)
  })

  it('writes wipeout DXF fields using raster-image subclass marker', () => {
    createWorkingDb()
    const wipeout = new AcDbWipeout()
    wipeout.ownerId = 'ABC'
    wipeout.position = new AcGePoint3d(1, 2, 3)
    wipeout.width = 5
    wipeout.height = 6
    wipeout.imageSize = new AcGePoint2d(5, 6)

    const filer = new AcDbDxfFiler()
    const result = wipeout.dxfOutFields(filer)
    const dxf = filer.toString()

    expect(result).toBe(wipeout)
    expect(dxf).toContain('100\nAcDbEntity\n')
    expect(dxf).toContain('100\nAcDbRasterImage\n')
    expect(dxf).not.toContain('AcDbWipeout')
    expect(dxf).toContain('10\n1\n20\n2\n30\n3\n')
    expect(dxf).toContain('13\n5\n23\n6\n')
  })
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbWipeout())
  })

  it('returns geometricExtents and updates when position and size change', () => {
    createWorkingDb()
    const wipeout = new AcDbWipeout()
    wipeout.position = new AcGePoint3d(0, 0, 0)
    wipeout.width = 10
    wipeout.height = 10

    expect(wipeout.geometricExtents.max).toMatchObject({ x: 10, y: 10 })

    wipeout.position = new AcGePoint3d(5, 5, 0)
    wipeout.width = 20
    wipeout.height = 30

    expect(wipeout.geometricExtents.min).toMatchObject({ x: 5, y: 5 })
    expect(wipeout.geometricExtents.max).toMatchObject({ x: 25, y: 35 })
  })
})
