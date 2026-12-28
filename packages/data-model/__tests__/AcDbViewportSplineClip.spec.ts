import { AcGePoint3d } from '@mlightcad/geometry-engine'

import { acdbHostApplicationServices } from '../src/base'
import { AcDbBlockTableRecord, AcDbDatabase } from '../src/database'
import { AcDbSpline, AcDbViewport } from '../src/entity'

const loop = [
  [0, 0],
  [6, 0],
  [6, 6],
  [3, 3],
  [0, 6],
  [0, 0]
]

function setup(spline: AcDbSpline) {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  const paperSpace = new AcDbBlockTableRecord()
  paperSpace.name = '*Paper_Space0'
  db.tables.blockTable.add(paperSpace)
  paperSpace.appendEntity(spline)

  const viewport = new AcDbViewport()
  viewport.number = 2
  viewport.viewCenter = new AcGePoint3d(100, 100, 0)
  viewport.width = 12
  viewport.height = 12
  viewport.clippingBoundaryId = spline.objectId
  viewport.statusBitFlags = 65536
  paperSpace.appendEntity(viewport)
  return viewport
}

function fitSpline(coords: number[][], closed = false): AcDbSpline {
  const fitPoints = coords.map(([x, y]) => new AcGePoint3d(x, y, 0))
  const spline = AcDbSpline.fromDwgSpline({
    flag: closed ? 9 : 8,
    degree: 3,
    numberOfControlPoints: 0,
    numberOfKnots: 0,
    numberOfFitPoints: fitPoints.length,
    controlPoints: [],
    knots: [],
    fitPoints
  })
  if (!spline) throw new Error('Failed to create spline')
  return spline
}

describe('AcDbViewport spline clipping', () => {
  it('clips to a fit-point spline whose endpoints coincide without a closed flag', () => {
    const spline = fitSpline(loop)
    expect(spline.closed).toBe(false)
    const viewport = setup(spline)

    expect(viewport.resolveClipBoundary()?.length).toBeGreaterThanOrEqual(8)
    expect(viewport.shouldDrawRectangularBorder()).toBe(false)
    expect(viewport.containsClipPoint({ x: 3, y: 1.5 })).toBe(true)
    expect(viewport.containsClipPoint({ x: 3, y: 5 })).toBe(false)
    expect(viewport.containsClipPoint({ x: 10, y: 1 })).toBe(false)
    expect(spline.closed).toBe(false)
  })

  it('clips to a geometrically closed control-point spline', () => {
    const spline = AcDbSpline.fromControlPoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 6, y: 0, z: 0 },
        { x: 6, y: 6, z: 0 },
        { x: 0, y: 6, z: 0 },
        { x: 0, y: 0, z: 0 }
      ],
      [0, 0, 0, 0, 0.5, 1, 1, 1, 1],
      undefined,
      3,
      false
    )!
    expect(spline.closed).toBe(false)
    expect(setup(spline).resolveClipBoundary()).toBeDefined()
  })

  it('keeps clipping to splines flagged as closed', () => {
    const viewport = setup(fitSpline(loop, true))
    expect(viewport.resolveClipBoundary()).toBeDefined()
    expect(viewport.shouldDrawRectangularBorder()).toBe(false)
  })

  it('falls back to the rectangle for an open spline', () => {
    const viewport = setup(fitSpline([...loop.slice(0, -1), [0, 1]]))
    expect(viewport.resolveClipBoundary()).toBeUndefined()
    expect(viewport.shouldDrawRectangularBorder()).toBe(true)
  })

  it.each([
    [0, 0],
    [10000000, -10000000]
  ])(
    'falls back to the rectangle for a collinear spline returning to its start at (%s, %s)',
    (x, y) => {
      const spline = fitSpline([
        [x, y],
        [x + 3, y + 3],
        [x + 6, y + 6],
        [x + 3, y + 3],
        [x, y]
      ])
      expect(spline.closed).toBe(false)
      const viewport = setup(spline)
      expect(viewport.resolveClipBoundary()).toBeUndefined()
      expect(viewport.shouldDrawRectangularBorder()).toBe(true)
    }
  )

  it('clips to a self-intersecting spline whose signed areas cancel out', () => {
    const coords = [
      [0, 0],
      [6, 6],
      [0, 6],
      [6, 0],
      [0, 0]
    ]
    const spline = AcDbSpline.fromControlPoints(
      coords.map(([x, y]) => ({ x, y, z: 0 })),
      [0, 0, 1, 2, 3, 4, 4],
      undefined,
      1,
      false
    )!
    expect(spline.closed).toBe(false)
    const viewport = setup(spline)
    expect(viewport.resolveClipBoundary()).toBeDefined()
    expect(viewport.containsClipPoint({ x: 1, y: 5 })).toBe(true)
  })

  it('does not clip to a geometrically closed spline when non-rect clipping is off', () => {
    const viewport = setup(fitSpline(loop))
    viewport.statusBitFlags = 0
    expect(viewport.resolveClipBoundary()).toBeUndefined()
    expect(viewport.shouldDrawRectangularBorder()).toBe(true)
  })
})
