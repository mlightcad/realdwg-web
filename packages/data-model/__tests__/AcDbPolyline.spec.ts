import {
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePoint3d,
  AcGeVector3d
} from '@mlightcad/geometry-engine'

import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import { TEMP_OBJECT_ID_PREFIX } from '../src/base/AcDbObject'
import { AcDbDatabase } from '../src/database'
import { AcDbSystemVariables } from '../src/database/AcDbSystemVariables'
import { AcDbSysVarManager } from '../src/database/AcDbSysVarManager'
import { AcDbPolyline } from '../src/entity'
import { AcDbOsnapMode } from '../src/misc'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'
import {
  attachEntityToNewModelSpace,
  getDxfGroupValues,
  setupWorkingDatabase
} from '../test-utils/entityTestUtils'

describe('AcDbPolyline', () => {
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbPolyline())
  })
  it('covers constructor defaults and basic getters/setters', () => {
    const polyline = new AcDbPolyline()

    expect(AcDbPolyline.typeName).toBe('Polyline')
    expect(polyline.dxfTypeName).toBe('LWPOLYLINE')
    expect(polyline.numberOfVertices).toBe(0)
    expect(polyline.elevation).toBe(0)
    expect(polyline.closed).toBe(false)

    polyline.elevation = 8
    polyline.closed = true

    expect(polyline.elevation).toBe(8)
    expect(polyline.closed).toBe(true)
  })

  it('falls back to temporary object id when working database is unavailable', () => {
    const services = acdbHostApplicationServices() as unknown as {
      _workingDatabase: AcDbDatabase | null
    }
    const previousDb = services._workingDatabase
    services._workingDatabase = null

    try {
      const polyline = new AcDbPolyline()
      expect(polyline.objectId.startsWith(TEMP_OBJECT_ID_PREFIX)).toBe(true)
    } finally {
      services._workingDatabase = previousDb
    }
  })

  it('supports add/get/remove/reset vertex operations', () => {
    const polyline = new AcDbPolyline()

    polyline.addVertexAt(0, new AcGePoint2d(1, 2), 0.5, 1.2, 3.4)
    polyline.addVertexAt(1, new AcGePoint2d(4, 5))
    polyline.addVertexAt(1, new AcGePoint2d(9, 7), -0.25)

    expect(polyline.numberOfVertices).toBe(3)
    expect(polyline.getPoint2dAt(0)).toEqual(new AcGePoint2d(1, 2))
    expect(polyline.getPoint2dAt(1)).toEqual(new AcGePoint2d(9, 7))
    expect(polyline.getPoint2dAt(2)).toEqual(new AcGePoint2d(4, 5))

    polyline.removeVertexAt(1)
    expect(polyline.numberOfVertices).toBe(2)
    expect(polyline.getPoint2dAt(1)).toEqual(new AcGePoint2d(4, 5))

    polyline.reset(true, 1)
    expect(polyline.numberOfVertices).toBe(1)

    polyline.reset(false)
    expect(polyline.numberOfVertices).toBe(0)
  })

  it('returns 3d points and geometric extents at current elevation', () => {
    const polyline = new AcDbPolyline()
    polyline.elevation = 6
    polyline.addVertexAt(0, new AcGePoint2d(-1, 2))
    polyline.addVertexAt(1, new AcGePoint2d(3, -4))

    expect(polyline.getPoint3dAt(0)).toEqual(new AcGePoint3d(-1, 2, 6))
    expect(polyline.getPoint3dAt(1)).toEqual(new AcGePoint3d(3, -4, 6))

    const extents = polyline.geometricExtents
    expect(extents.min).toMatchObject({ x: -1, y: -4, z: 6 })
    expect(extents.max).toMatchObject({ x: 3, y: 2, z: 6 })
  })

  it('updates geometricExtents when vertices and elevation change', () => {
    const polyline = new AcDbPolyline()
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))
    polyline.addVertexAt(1, new AcGePoint2d(2, 0))

    expect(polyline.geometricExtents.max).toMatchObject({ x: 2, y: 0, z: 0 })

    polyline.addVertexAt(2, new AcGePoint2d(2, 5))
    polyline.elevation = 3

    expect(polyline.geometricExtents.min).toMatchObject({ x: 0, y: 0, z: 3 })
    expect(polyline.geometricExtents.max).toMatchObject({ x: 2, y: 5, z: 3 })
  })

  it('returns grip points and osnap points for supported modes', () => {
    const db = setupWorkingDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldGrips = manager.getVar(AcDbSystemVariables.GRIPS, db)
    manager.setVar(AcDbSystemVariables.GRIPS, 1, db)

    const polyline = new AcDbPolyline()
    polyline.elevation = 2
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))
    polyline.addVertexAt(1, new AcGePoint2d(2, 0))
    polyline.addVertexAt(2, new AcGePoint2d(2, 3))

    const grips = polyline.subGetGripPoints()
    expect(grips).toEqual([
      new AcGePoint3d(0, 0, 2),
      new AcGePoint3d(2, 0, 2),
      new AcGePoint3d(2, 3, 2)
    ])

    const endpointSnaps: AcGePoint3d[] = []
    polyline.subGetOsnapPoints(
      AcDbOsnapMode.EndPoint,
      new AcGePoint3d(),
      new AcGePoint3d(),
      endpointSnaps
    )
    expect(endpointSnaps).toEqual(grips)

    const midPoints: AcGePoint3d[] = []
    polyline.subGetOsnapPoints(
      AcDbOsnapMode.MidPoint,
      new AcGePoint3d(),
      new AcGePoint3d(),
      midPoints
    )
    expect(midPoints).toHaveLength(2)
    expect(midPoints[0]).toMatchObject({ x: 1, y: 0, z: 2 })

    const nearestPoints: AcGePoint3d[] = []
    polyline.subGetOsnapPoints(
      AcDbOsnapMode.Nearest,
      new AcGePoint3d(1, 1, 0),
      new AcGePoint3d(),
      nearestPoints
    )
    expect(nearestPoints).toHaveLength(1)
    expect(nearestPoints[0]).toMatchObject({ x: 1, y: 0, z: 2 })

    const perpendicularPoints: AcGePoint3d[] = []
    polyline.subGetOsnapPoints(
      AcDbOsnapMode.Perpendicular,
      new AcGePoint3d(1, 1, 0),
      new AcGePoint3d(),
      perpendicularPoints
    )
    expect(perpendicularPoints).toHaveLength(1)
    expect(perpendicularPoints[0]).toMatchObject({ x: 1, y: 0, z: 2 })

    const centerSnaps: AcGePoint3d[] = []
    polyline.subGetOsnapPoints(
      AcDbOsnapMode.Center,
      new AcGePoint3d(),
      new AcGePoint3d(),
      centerSnaps
    )
    expect(centerSnaps).toHaveLength(0)

    manager.setVar(AcDbSystemVariables.GRIPS, oldGrips as number, db)
  })

  it('returns segment midpoint grips when GRIPS is 2', () => {
    const db = setupWorkingDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldGrips = manager.getVar(AcDbSystemVariables.GRIPS, db)
    manager.setVar(AcDbSystemVariables.GRIPS, 2, db)

    const polyline = new AcDbPolyline()
    polyline.elevation = 2
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))
    polyline.addVertexAt(1, new AcGePoint2d(2, 0))
    polyline.addVertexAt(2, new AcGePoint2d(2, 3))

    const grips = polyline.subGetGripPoints()
    expect(grips).toHaveLength(5)
    expect(grips.slice(0, 3)).toEqual([
      new AcGePoint3d(0, 0, 2),
      new AcGePoint3d(2, 0, 2),
      new AcGePoint3d(2, 3, 2)
    ])
    expect(grips[3]).toMatchObject({ x: 1, y: 0, z: 2 })
    expect(grips[4]).toMatchObject({ x: 2, y: 1.5, z: 2 })

    manager.setVar(AcDbSystemVariables.GRIPS, oldGrips as number, db)
  })

  it('moves segment midpoint grips by translating both segment vertices', () => {
    const db = setupWorkingDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldGrips = manager.getVar(AcDbSystemVariables.GRIPS, db)
    manager.setVar(AcDbSystemVariables.GRIPS, 2, db)

    const polyline = new AcDbPolyline()
    polyline.elevation = 2
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))
    polyline.addVertexAt(1, new AcGePoint2d(2, 0))
    polyline.addVertexAt(2, new AcGePoint2d(2, 3))

    polyline.subMoveGripPointsAt([3], new AcGeVector3d(1, 0, 0))

    expect(polyline.getPoint2dAt(0)).toEqual(new AcGePoint2d(1, 0))
    expect(polyline.getPoint2dAt(1)).toEqual(new AcGePoint2d(3, 0))
    expect(polyline.getPoint2dAt(2)).toEqual(new AcGePoint2d(2, 3))

    manager.setVar(AcDbSystemVariables.GRIPS, oldGrips as number, db)
  })

  it('moves vertex grip points by index', () => {
    const polyline = new AcDbPolyline()
    polyline.elevation = 2
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))
    polyline.addVertexAt(1, new AcGePoint2d(2, 0))
    polyline.addVertexAt(2, new AcGePoint2d(2, 3))

    polyline.subMoveGripPointsAt([1], new AcGeVector3d(1, 2, 0))

    expect(polyline.getPoint2dAt(1)).toEqual(new AcGePoint2d(3, 2))
    expect(polyline.getPoint3dAt(1)).toMatchObject({ x: 3, y: 2, z: 2 })
  })

  it('transforms points, updates elevation and flips bulges for mirrored transforms', () => {
    const polyline = new AcDbPolyline()
    polyline.elevation = 3
    polyline.addVertexAt(0, new AcGePoint2d(1, 2), 0.5)
    polyline.addVertexAt(1, new AcGePoint2d(4, 5), -1)

    expect(
      polyline.transformBy(new AcGeMatrix3d().makeTranslation(10, -2, 4))
    ).toBe(polyline)
    expect(polyline.elevation).toBe(7)
    expect(polyline.getPoint2dAt(0)).toEqual(new AcGePoint2d(11, 0))
    expect(polyline.getPoint2dAt(1)).toEqual(new AcGePoint2d(14, 3))

    const verticesProp = polyline.properties.groups
      .find(g => g.groupName === 'geometry')
      ?.properties.find(p => p.name === 'vertices')
    const verticesBeforeMirror = verticesProp?.accessor.get() as Array<{
      bulge?: number
    }>
    // Mutating the returned copy must not touch the entity...
    verticesBeforeMirror[0].bulge = 0
    expect(
      (verticesProp?.accessor.get() as Array<{ bulge?: number }>)[0].bulge
    ).toBe(0.5)
    // ...writing it back through the accessor does.
    verticesProp?.accessor.set?.(verticesBeforeMirror)

    polyline.transformBy(new AcGeMatrix3d().makeScale(-1, 1, 1))

    const vertices = polyline.properties.groups
      .find(g => g.groupName === 'geometry')
      ?.properties.find(p => p.name === 'vertices')
      ?.accessor.get() as Array<{ bulge?: number }>

    expect(vertices[0].bulge).toBeCloseTo(0, 12)
    expect(vertices[1].bulge).toBe(1)

    const afterMirrorLength = Number(
      polyline.properties.groups
        .find(g => g.groupName === 'geometry')
        ?.properties.find(p => p.name === 'length')
        ?.accessor.get() ?? 0
    )
    expect(afterMirrorLength).toBeGreaterThan(0)
  })

  it('exposes properties with working accessors', () => {
    const polyline = new AcDbPolyline()
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0.25, 2, 3)
    polyline.addVertexAt(1, new AcGePoint2d(3, 4))

    const props = polyline.properties
    expect(props.type).toBe(polyline.type)

    const geometryGroup = props.groups.find(g => g.groupName === 'geometry')
    const othersGroup = props.groups.find(g => g.groupName === 'others')

    expect(geometryGroup).toBeDefined()
    expect(othersGroup).toBeDefined()

    const verticesProp = geometryGroup!.properties.find(
      p => p.name === 'vertices'
    )
    const elevationProp = geometryGroup!.properties.find(
      p => p.name === 'elevation'
    )
    const lengthProp = geometryGroup!.properties.find(p => p.name === 'length')
    const closedProp = othersGroup!.properties.find(p => p.name === 'closed')

    expect(verticesProp?.editable).toBe(true)
    expect(verticesProp?.itemSchema?.properties.map(p => p.name)).toEqual([
      'x',
      'y',
      'bulge',
      'startWidth',
      'endWidth'
    ])

    const vertices = verticesProp?.accessor.get() as Array<{
      x: number
      y: number
      bulge?: number
      startWidth?: number
      endWidth?: number
    }>

    expect(vertices).toHaveLength(2)
    expect(vertices[0]).toMatchObject({
      x: 0,
      y: 0,
      bulge: 0.25,
      startWidth: 2,
      endWidth: 3
    })
    expect(vertices[1]).toMatchObject({
      x: 3,
      y: 4,
      bulge: 0
    })
    expect(vertices[1].startWidth).toBe(0)
    expect(vertices[1].endWidth).toBe(0)

    // Palette copies must not alias internal vertex storage.
    vertices[0].x = 99
    expect((verticesProp?.accessor.get() as Array<{ x: number }>)[0].x).toBe(0)

    expect(Number(lengthProp?.accessor.get())).toBeGreaterThan(5)

    elevationProp?.accessor.set?.(9)
    closedProp?.accessor.set?.(true)

    expect(elevationProp?.accessor.get()).toBe(9)
    expect(closedProp?.accessor.get()).toBe(true)
  })

  it('draws with sampled points using current elevation', () => {
    const polyline = new AcDbPolyline()
    polyline.elevation = 5
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))
    polyline.addVertexAt(1, new AcGePoint2d(2, 0))

    const giEntity = { id: 'polyline-gi' }
    const renderer = {
      lines: jest.fn(() => giEntity)
    }

    const result = polyline.subWorldDraw(renderer as never)
    expect(result).toBe(giEntity)
    expect(renderer.lines).toHaveBeenCalledTimes(1)

    const [points] = renderer.lines.mock.calls[0] as unknown as [AcGePoint3d[]]
    expect(points.length).toBeGreaterThan(1)
    expect(points.every(point => point.z === 5)).toBe(true)
  })

  it('renders constant-width polyline as filled area', () => {
    const polyline = new AcDbPolyline()
    polyline.elevation = 2
    polyline.closed = true
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 2, 2)
    polyline.addVertexAt(1, new AcGePoint2d(10, 0), 0, 2, 2)
    polyline.addVertexAt(2, new AcGePoint2d(10, 5), 0, 2, 2)
    polyline.addVertexAt(3, new AcGePoint2d(0, 5), 0, 2, 2)

    const giEntity = { id: 'wide-polyline-gi' }
    const renderer = {
      lines: jest.fn(),
      area: jest.fn(() => giEntity),
      offsetRing: jest.fn(() => giEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 30,
          definitionLines: [
            {
              angle: 0,
              base: { x: 0, y: 0 },
              offset: { x: 1, y: 0 },
              dashLengths: []
            }
          ]
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)
    const [outer, inner] = (renderer.offsetRing as jest.Mock).mock.calls[0] as [
      Array<{ x: number; y: number; z: number }>,
      Array<{ x: number; y: number; z: number }>
    ]
    const loopBoxes = [outer, inner]
      .map(points => ({
        minX: Math.min(...points.map(point => point.x)),
        maxX: Math.max(...points.map(point => point.x)),
        minY: Math.min(...points.map(point => point.y)),
        maxY: Math.max(...points.map(point => point.y))
      }))
      .sort(
        (a, b) =>
          (b.maxX - b.minX) * (b.maxY - b.minY) -
          (a.maxX - a.minX) * (a.maxY - a.minY)
      )

    expect(result).toBe(giEntity)
    expect(renderer.offsetRing).toHaveBeenCalledTimes(1)
    expect(renderer.area).not.toHaveBeenCalled()
    expect(renderer.lines).not.toHaveBeenCalled()
    expect(outer).toHaveLength(inner.length)
    expect(outer.every(point => point.z === 2)).toBe(true)
    expect(loopBoxes[0]).toMatchObject({
      minX: -1,
      maxX: 11,
      minY: -1,
      maxY: 6
    })
    expect(loopBoxes[1]).toMatchObject({
      minX: 1,
      maxX: 9,
      minY: 1,
      maxY: 4
    })
    expect(renderer.subEntityTraits.fillType).toMatchObject({
      solidFill: true,
      patternAngle: 0
    })
    expect(
      (renderer.subEntityTraits.fillType as { isHatchFill?: boolean })
        .isHatchFill
    ).toBeUndefined()
  })

  it('renders open taper 0→width (valve triangle) as filled area', () => {
    // Matches GAS-Valve / GAS-PRV LWPOLYLINE: 2 verts, startWidth 0, endWidth 0.75.
    const polyline = new AcDbPolyline()
    polyline.closed = false
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 0, 0.75)
    polyline.addVertexAt(1, new AcGePoint2d(0.661766, 0), 0, 0.25, 0.25)

    const areaEntity = { id: 'valve-taper-wide-polyline-gi' }
    const strokeEntity = { id: 'valve-taper-centerline' }
    const groupEntity = { id: 'valve-taper-group' }
    const renderer = {
      lines: jest.fn(() => strokeEntity),
      area: jest.fn(() => areaEntity),
      group: jest.fn(() => groupEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)
    const areaArg = (renderer.area as jest.Mock).mock.calls[0]?.[0] as {
      area: number
      loops: unknown[]
    }

    expect(result).toBe(groupEntity)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.group).toHaveBeenCalledWith([areaEntity, strokeEntity])
    expect(areaArg.loops.length).toBeGreaterThan(0)
    expect(Math.abs(areaArg.area)).toBeGreaterThan(0)
  })

  it('renders closed circular wide polyline (Blowoff) as solid filled disk', () => {
    // Blowoff block: closed LWPOLYLINE, 2 verts, bulge=1 each (full circle),
    // constant width == diameter so the inner offset collapses to a point.
    const polyline = new AcDbPolyline()
    polyline.closed = true
    polyline.addVertexAt(0, new AcGePoint2d(-0.25, 0), 1, 0.5, 0.5)
    polyline.addVertexAt(1, new AcGePoint2d(0.25, 0), 1, 0.5, 0.5)

    const areaEntity = { id: 'blowoff-filled-disk-gi' }
    const strokeEntity = { id: 'blowoff-centerline' }
    const groupEntity = { id: 'blowoff-group' }
    const renderer = {
      lines: jest.fn(() => strokeEntity),
      area: jest.fn(() => areaEntity),
      group: jest.fn(() => groupEntity),
      offsetRing: jest.fn(),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)
    const areaArg = (renderer.area as jest.Mock).mock.calls[0]?.[0] as {
      area: number
      loops: unknown[]
    }

    // Offset ring declines a collapsed inner; area fill + centerline remain.
    expect(renderer.offsetRing).not.toHaveBeenCalled()
    expect(result).toBe(groupEntity)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.group).toHaveBeenCalledWith([areaEntity, strokeEntity])
    expect(areaArg.loops.length).toBe(1)
    expect(Math.abs(areaArg.area)).toBeGreaterThan(0.5)
    // Closed fallthrough must close the hairline seam and not leave solid fill
    // on traits when stroking the centerline.
    expect(renderer.subEntityTraits.fillType.solidFill).toBe(false)
    const strokeArg = (renderer.lines as jest.Mock).mock
      .calls[0]?.[0] as Array<{
      x: number
      y: number
    }>
    expect(strokeArg.length).toBeGreaterThanOrEqual(3)
    expect(strokeArg[0].x).toBe(strokeArg[strokeArg.length - 1].x)
    expect(strokeArg[0].y).toBe(strokeArg[strokeArg.length - 1].y)
  })

  it('renders variable-width polyline as filled area', () => {
    const polyline = new AcDbPolyline()
    polyline.elevation = 0
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 1, 6)
    polyline.addVertexAt(1, new AcGePoint2d(20, 0), 0, 6, 2)
    polyline.addVertexAt(2, new AcGePoint2d(25, 8), 0, 2, 2)

    const areaEntity = { id: 'variable-width-polyline-gi' }
    const strokeEntity = { id: 'variable-width-centerline' }
    const groupEntity = { id: 'variable-width-group' }
    const renderer = {
      lines: jest.fn(() => strokeEntity),
      area: jest.fn(() => areaEntity),
      group: jest.fn(() => groupEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)
    expect(result).toBe(groupEntity)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.group).toHaveBeenCalledWith([areaEntity, strokeEntity])
    expect(
      (renderer.subEntityTraits.fillType as { isHatchFill?: boolean })
        .isHatchFill
    ).toBeUndefined()
  })

  it('renders open constant-width polyline as a band without filling interior', () => {
    const polyline = new AcDbPolyline()
    polyline.closed = false
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 40, 40)
    polyline.addVertexAt(1, new AcGePoint2d(200, 0), 0, 40, 40)
    polyline.addVertexAt(2, new AcGePoint2d(200, 400), 0, 40, 40)
    polyline.addVertexAt(3, new AcGePoint2d(0, 400), 0, 40, 40)
    polyline.addVertexAt(4, new AcGePoint2d(0, 200), 0, 40, 40)

    // Fill + centerline stroke cannot share one direct-batch payload.
    expect(polyline.directBatchPrimitive).toBeNull()

    const areaEntity = { id: 'open-wide-polyline-gi' }
    const strokeEntity = { id: 'open-wide-centerline' }
    const groupEntity = { id: 'open-wide-group' }
    const renderer = {
      lines: jest.fn(() => strokeEntity),
      area: jest.fn(() => areaEntity),
      group: jest.fn(() => groupEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)
    const areaArg = (renderer.area as jest.Mock).mock.calls[0][0] as {
      area: number
      loops: unknown[]
    }

    expect(result).toBe(groupEntity)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(areaArg.loops.length).toBeGreaterThan(1)
    expect(Math.abs(areaArg.area)).toBeLessThan(200 * 400)
    expect(Math.abs(areaArg.area)).toBeGreaterThan(0)
  })

  it('renders a wide polyline with width when the path revisits a point', () => {
    const polyline = new AcDbPolyline()
    polyline.closed = false
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 40, 40)
    polyline.addVertexAt(1, new AcGePoint2d(200, 0), 0, 40, 40)
    polyline.addVertexAt(2, new AcGePoint2d(200, 400), 0, 40, 40)
    polyline.addVertexAt(3, new AcGePoint2d(0, 400), 0, 40, 40)
    polyline.addVertexAt(4, new AcGePoint2d(0, 400), 0, 40, 40)
    polyline.addVertexAt(5, new AcGePoint2d(0, 200), 0, 40, 40)

    const areaEntity = { id: 'revisited-wide-polyline-gi' }
    const strokeEntity = { id: 'revisited-wide-centerline' }
    const groupEntity = { id: 'revisited-wide-group' }
    const renderer = {
      lines: jest.fn(() => strokeEntity),
      area: jest.fn(() => areaEntity),
      group: jest.fn(() => groupEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)
    const areaArg = (renderer.area as jest.Mock).mock.calls[0][0] as {
      area: number
      loops: unknown[]
    }

    expect(result).toBe(groupEntity)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(areaArg.loops.length).toBeGreaterThan(0)
    expect(Math.abs(areaArg.area)).toBeGreaterThan(0)
    expect(Math.abs(areaArg.area)).toBeLessThan(200 * 400)
  })

  it('renders every segment of a retraced wide polyline instead of merging subpaths into one hole-cancelling area (#730)', () => {
    // Out-and-back path: 0,0 -> 10,0 -> 20,0 -> 10,0 -> 10,50. The point
    // (10,0) is revisited more than one step later, so
    // splitWidePolylineProfileAtRevisits splits this into two overlapping
    // subpaths. Start and end stay far apart so this does not take the
    // nearly-closed offsetRing path. Pouring both subpaths' loops into one
    // shared AcGeArea2d treated the second subpath's own outer band as a
    // hole inside the first's, silently losing coverage. Each subpath must
    // now get its own area and its own renderer.area() call.
    const polyline = new AcDbPolyline()
    polyline.closed = false
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 4, 4)
    polyline.addVertexAt(1, new AcGePoint2d(10, 0), 0, 4, 4)
    polyline.addVertexAt(2, new AcGePoint2d(20, 0), 0, 4, 4)
    polyline.addVertexAt(3, new AcGePoint2d(10, 0), 0, 4, 4)
    polyline.addVertexAt(4, new AcGePoint2d(10, 50), 0, 4, 4)

    // Multi-area draw must stay off the direct-batch 'area' path.
    expect(polyline.directBatchPrimitive).toBeNull()

    const areaEntities = [{ id: 'subpath-1' }, { id: 'subpath-2' }]
    const strokeEntity = { id: 'retraced-centerline' }
    const groupEntity = { id: 'retraced-wide-polyline-group' }
    const renderer = {
      lines: jest.fn(() => strokeEntity),
      area: jest.fn(() => areaEntities.shift()),
      group: jest.fn(() => groupEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)

    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.area).toHaveBeenCalledTimes(2)
    expect(renderer.group).toHaveBeenCalledTimes(1)
    expect(renderer.group).toHaveBeenCalledWith([
      { id: 'subpath-1' },
      { id: 'subpath-2' },
      strokeEntity
    ])
    expect(result).toBe(groupEntity)

    // Subpath 1: three 10×4 quads (out-and-back). Subpath 2: one 50×4 vertical
    // band. Loops stay in separate areas so they are not nested as holes.
    const areaCalls = renderer.area.mock.calls as unknown as Array<
      [{ loops: unknown[] }]
    >
    let totalLoops = 0
    for (const [areaArg] of areaCalls) {
      expect(areaArg.loops.length).toBeGreaterThan(0)
      totalLoops += areaArg.loops.length
    }
    expect(totalLoops).toBeGreaterThanOrEqual(4)
  })

  it('renders nearly-closed open wide polyline via offsetRing', () => {
    const polyline = new AcDbPolyline()
    polyline.closed = false
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 2, 2)
    polyline.addVertexAt(1, new AcGePoint2d(10, 0), 0, 2, 2)
    polyline.addVertexAt(2, new AcGePoint2d(10, 5), 0, 2, 2)
    polyline.addVertexAt(3, new AcGePoint2d(0, 5), 0, 2, 2)

    // offsetRing is not a single area() call — stay off direct batching.
    expect(polyline.directBatchPrimitive).toBeNull()

    const giEntity = { id: 'nearly-closed-wide-polyline-gi' }
    const renderer = {
      lines: jest.fn(),
      area: jest.fn(),
      offsetRing: jest.fn(() => giEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)

    expect(result).toBe(giEntity)
    expect(renderer.offsetRing).toHaveBeenCalledTimes(1)
    expect(renderer.area).not.toHaveBeenCalled()
    expect(renderer.lines).not.toHaveBeenCalled()
    const [outer, inner] = (renderer.offsetRing as jest.Mock).mock.calls[0] as [
      Array<{ x: number; y: number }>,
      Array<{ x: number; y: number }>
    ]
    expect(outer.length).toBeGreaterThanOrEqual(3)
    expect(inner.length).toBe(outer.length)
  })

  it('renders large nearly-closed building-outline wide polyline via offsetRing', () => {
    // Building-scale outline: inner/outer area ratio is ~1.0. The old
    // INNER_TO_OUTER_MAX_RATIO gate rejected these and fell back to open-band
    // quads that dropped segments under area hierarchy nesting (#722).
    const polyline = new AcDbPolyline()
    polyline.closed = false
    const width = 60
    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, width, width)
    polyline.addVertexAt(1, new AcGePoint2d(25000, 0), 0, width, width)
    polyline.addVertexAt(2, new AcGePoint2d(25000, 10500), 0, width, width)
    polyline.addVertexAt(3, new AcGePoint2d(0, 10500), 0, width, width)
    polyline.addVertexAt(4, new AcGePoint2d(0, 0), 0, width, width)

    const giEntity = { id: 'building-outline-wide-polyline-gi' }
    const renderer = {
      lines: jest.fn(),
      area: jest.fn(),
      offsetRing: jest.fn(() => giEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)

    expect(result).toBe(giEntity)
    expect(renderer.offsetRing).toHaveBeenCalledTimes(1)
    expect(renderer.area).not.toHaveBeenCalled()
    expect(renderer.lines).not.toHaveBeenCalled()
  })

  it('renders open stadium wide polyline as a segment band instead of a ring', () => {
    const polyline = new AcDbPolyline()
    polyline.closed = false
    polyline.addVertexAt(0, new AcGePoint2d(0, 120), 0, 10, 10)
    polyline.addVertexAt(1, new AcGePoint2d(0, 130), -1, 10, 10)
    polyline.addVertexAt(2, new AcGePoint2d(70, 130), 0, 10, 10)
    polyline.addVertexAt(3, new AcGePoint2d(70, -70), -1, 10, 10)
    polyline.addVertexAt(4, new AcGePoint2d(0, -70), 0, 10, 10)
    polyline.addVertexAt(5, new AcGePoint2d(0, -60), 0, 10, 10)

    const areaEntity = { id: 'open-stadium-wide-polyline-gi' }
    const strokeEntity = { id: 'open-stadium-centerline' }
    const groupEntity = { id: 'open-stadium-group' }
    const renderer = {
      lines: jest.fn(() => strokeEntity),
      area: jest.fn(() => areaEntity),
      group: jest.fn(() => groupEntity),
      subEntityTraits: {
        fillType: {
          solidFill: false,
          patternAngle: 0,
          definitionLines: []
        }
      }
    }

    const result = polyline.subWorldDraw(renderer as never)
    const areaArg = (renderer.area as jest.Mock).mock.calls[0][0] as {
      loops: unknown[]
      area: number
    }

    expect(result).toBe(groupEntity)
    expect(renderer.area).toHaveBeenCalledTimes(1)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(areaArg.loops.length).toBeGreaterThan(2)
    expect(areaArg.area).toBeLessThan(70 * 200)
  })

  it('writes LWPOLYLINE-specific dxf fields and vertices', () => {
    const polyline = new AcDbPolyline()
    attachEntityToNewModelSpace(polyline)

    polyline.closed = true
    polyline.elevation = 12
    polyline.addVertexAt(0, new AcGePoint2d(1, 2))
    polyline.addVertexAt(1, new AcGePoint2d(3, 4))

    const filer = new AcDbDxfFiler()
    expect(polyline.dxfOutFields(filer)).toBe(polyline)

    const dxf = filer.toString()
    expect(getDxfGroupValues(dxf, 100)).toContain('AcDbPolyline')
    expect(getDxfGroupValues(dxf, 90)).toContain('2')
    expect(getDxfGroupValues(dxf, 70)).toContain('1')
    expect(getDxfGroupValues(dxf, 38)).toContain('12')
    expect(getDxfGroupValues(dxf, 10)).toEqual(['1', '3'])
    expect(getDxfGroupValues(dxf, 20)).toEqual(['2', '4'])
  })

  it('writes constant width as group 43 for uniform thick polylines', () => {
    const polyline = new AcDbPolyline()
    attachEntityToNewModelSpace(polyline)

    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0, 40, 40)
    polyline.addVertexAt(1, new AcGePoint2d(100, 0), 0, 40, 40)

    const filer = new AcDbDxfFiler()
    polyline.dxfOutFields(filer)

    const dxf = filer.toString()
    expect(getDxfGroupValues(dxf, 43)).toEqual(['40'])
    expect(getDxfGroupValues(dxf, 40)).toEqual([])
    expect(getDxfGroupValues(dxf, 41)).toEqual([])
  })

  it('writes per-vertex widths and bulges when width is not constant', () => {
    const polyline = new AcDbPolyline()
    attachEntityToNewModelSpace(polyline)

    polyline.addVertexAt(0, new AcGePoint2d(0, 0), 0.5, 10, 20)
    polyline.addVertexAt(1, new AcGePoint2d(100, 0), 0, 5, 5)

    const filer = new AcDbDxfFiler()
    polyline.dxfOutFields(filer)

    const dxf = filer.toString()
    expect(getDxfGroupValues(dxf, 43)).toEqual([])
    expect(getDxfGroupValues(dxf, 40)).toEqual(['10', '5'])
    expect(getDxfGroupValues(dxf, 41)).toEqual(['20', '5'])
    expect(getDxfGroupValues(dxf, 42)).toEqual(['0.5'])
  })

  it('writes closed flag as 0 in dxf fields when polyline is open', () => {
    const polyline = new AcDbPolyline()
    attachEntityToNewModelSpace(polyline)

    polyline.closed = false
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))

    const filer = new AcDbDxfFiler()
    polyline.dxfOutFields(filer)

    const dxf = filer.toString()
    expect(getDxfGroupValues(dxf, 70)).toContain('0')
  })

  it('offsets a closed square', () => {
    const poly = new AcDbPolyline()
    poly.addVertexAt(0, new AcGePoint2d(0, 0))
    poly.addVertexAt(1, new AcGePoint2d(10, 0))
    poly.addVertexAt(2, new AcGePoint2d(10, 10))
    poly.addVertexAt(3, new AcGePoint2d(0, 10))
    poly.closed = true
    const [result] = poly.getOffsetCurves(1) as AcDbPolyline[]
    expect(result.numberOfVertices).toBe(4)
    const xs: number[] = []
    const ys: number[] = []
    for (let i = 0; i < result.numberOfVertices; i++) {
      const point = result.getPoint2dAt(i)
      xs.push(point.x)
      ys.push(point.y)
    }
    expect(Math.min(...xs)).toBeCloseTo(1)
    expect(Math.max(...xs)).toBeCloseTo(9)
    expect(Math.min(...ys)).toBeCloseTo(1)
    expect(Math.max(...ys)).toBeCloseTo(9)
  })

  it('offsets an open polyline with 2 vertices', () => {
    const poly = new AcDbPolyline()
    poly.addVertexAt(0, new AcGePoint2d(0, 0))
    poly.addVertexAt(1, new AcGePoint2d(10, 0))
    const [result] = poly.getOffsetCurves(2) as AcDbPolyline[]
    expect(result.numberOfVertices).toBe(2)
    expect(result.getPoint2dAt(0).y).toBeCloseTo(2)
    expect(result.getPoint2dAt(1).y).toBeCloseTo(2)
  })

  it('offsets an open polyline with a bulge arc segment', () => {
    const poly = new AcDbPolyline()
    poly.addVertexAt(0, new AcGePoint2d(0, 0), 1)
    poly.addVertexAt(1, new AcGePoint2d(10, 0))
    // The counterclockwise semicircle runs below the chord with its center on
    // the left, so a positive offset shrinks it.
    const minY = (offsetDist: number) => {
      const [result] = poly.getOffsetCurves(offsetDist) as AcDbPolyline[]
      let min = Infinity
      for (let i = 0; i < result.numberOfVertices; i++) {
        min = Math.min(min, result.getPoint2dAt(i).y)
      }
      return min
    }
    expect(minY(1)).toBeCloseTo(-4, 2)
    expect(minY(-1)).toBeCloseTo(-6, 2)
  })

  it.each([
    // The arcs run below the chord from (0,0) to (10,0), centers on the left.
    ['minor arc', 0.5, { x: 5, y: -1 }, 1],
    ['minor arc', 0.5, { x: 5, y: -4 }, -1],
    ['minor arc', 0.5, { x: 5, y: 1 }, 1],
    ['semicircle', 1, { x: 5, y: -3 }, 1],
    ['semicircle', 1, { x: 5, y: -7 }, -1],
    ['clockwise semicircle', -1, { x: 5, y: 3 }, -1],
    ['clockwise semicircle', -1, { x: 5, y: 7 }, 1]
  ])(
    'picks the offset side of a %s (bulge %d) at %o from the arc',
    (_name, bulge, point, side) => {
      const poly = new AcDbPolyline()
      poly.addVertexAt(0, new AcGePoint2d(0, 0), bulge)
      poly.addVertexAt(1, new AcGePoint2d(10, 0))
      expect(poly.getOffsetSideAtPoint({ ...point, z: 0 })).toBe(side)
    }
  )

  it.each([1e-14, -1e-14])(
    'picks the offset side of a nearly straight segment (bulge %p) like a line',
    bulge => {
      const poly = new AcDbPolyline()
      poly.addVertexAt(0, new AcGePoint2d(0, 0), bulge)
      poly.addVertexAt(1, new AcGePoint2d(10, 0))
      expect(poly.getOffsetSideAtPoint({ x: 5, y: 0.01, z: 0 })).toBe(1)
      expect(poly.getOffsetSideAtPoint({ x: 5, y: -0.01, z: 0 })).toBe(-1)
    }
  )

  it('computes area for closed polyline and returns 0 when open', () => {
    const polyline = new AcDbPolyline()
    polyline.closed = true
    polyline.addVertexAt(0, new AcGePoint2d(0, 0))
    polyline.addVertexAt(1, new AcGePoint2d(10, 0))
    polyline.addVertexAt(2, new AcGePoint2d(10, 5))
    polyline.addVertexAt(3, new AcGePoint2d(0, 5))
    expect(polyline.area).toBeCloseTo(50, 8)

    polyline.closed = false
    expect(polyline.area).toBe(0)
  })

  it('reports the area of a closed 2-vertex bulged polyline (DONUT)', () => {
    // A closed LWPOLYLINE with bulge = 1 on both vertices is how DWG/DXF store
    // a circle or a DONUT centerline; its area must be PI * r^2, not 0.
    const donut = new AcDbPolyline()
    donut.closed = true
    donut.addVertexAt(0, new AcGePoint2d(0, 0), 1)
    donut.addVertexAt(1, new AcGePoint2d(10, 0), 1)
    expect(donut.area).toBeCloseTo(25 * Math.PI, 10)

    // The same geometry left open encloses nothing.
    donut.closed = false
    expect(donut.area).toBe(0)
  })

  it('maps OCS vertices to WCS for extrusion (0,0,-1)', () => {
    const polyline = new AcDbPolyline()
    polyline.normal = new AcGeVector3d(0, 0, -1)
    polyline.addVertexAt(0, new AcGePoint2d(1000, 500))
    polyline.addVertexAt(1, new AcGePoint2d(1100, 520))

    expect(polyline.getPoint2dAt(0)).toEqual(new AcGePoint2d(1000, 500))
    expect(polyline.getPoint3dAt(0)).toMatchObject({ x: -1000, y: 500, z: 0 })
    expect(polyline.getPoint3dAt(1)).toMatchObject({ x: -1100, y: 520, z: 0 })

    const extents = polyline.geometricExtents
    expect(extents.min.x).toBeCloseTo(-1100, 8)
    expect(extents.max.x).toBeCloseTo(-1000, 8)
    expect(extents.min.y).toBeCloseTo(500, 8)
    expect(extents.max.y).toBeCloseTo(520, 8)

    const renderer = { lines: jest.fn(() => ({})) }
    polyline.subWorldDraw(renderer as never)
    expect(renderer.lines).toHaveBeenCalledWith([
      expect.objectContaining({ x: -1000, y: 500, z: 0 }),
      expect.objectContaining({ x: -1100, y: 520, z: 0 })
    ])
  })
})
