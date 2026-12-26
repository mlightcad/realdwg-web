import {
  AcGePoint2d,
  AcGePoint3d,
  AcGePoint3dLike
} from '@mlightcad/geometry-engine'

import {
  AcDb2dPolyline,
  AcDbCurve,
  AcDbPoly2dType,
  AcDbPolyline
} from '../src/entity'
import { AcDbOsnapMode } from '../src/misc'

/** x, y and bulge in the OCS. */
type Vertex = [number, number, number]

const SHAPE: Vertex[] = [
  [1, 0, 0],
  [3, 0, 0.5],
  [3, 2, 0]
]
const ELEVATION = 5

type Create = (vertices: Vertex[], elevation: number, z: number) => AcDbCurve

/**
 * The OCS of the normal (0,0,-1) maps (x, y, z) to (-x, y, -z). A polyline
 * with that normal and a polyline with the normal +Z, mirrored vertices and
 * negated bulges cover the same WCS points.
 */
function mirrored(vertices: Vertex[]): Vertex[] {
  return vertices.map(([x, y, bulge]) => [-x, y, -bulge])
}

function lwpolyline(vertices: Vertex[], elevation: number, z: number) {
  const polyline = new AcDbPolyline()
  vertices.forEach(([x, y, bulge], i) =>
    polyline.addVertexAt(i, new AcGePoint2d(x, y), bulge)
  )
  polyline.elevation = elevation
  polyline.normal = { x: 0, y: 0, z }
  return polyline
}

function polyline2d(vertices: Vertex[], elevation: number, z: number) {
  const polyline = new AcDb2dPolyline(
    AcDbPoly2dType.SimplePoly,
    vertices.map(([x, y]) => new AcGePoint3d(x, y, 0)),
    elevation,
    false,
    0,
    0,
    vertices.map(([, , bulge]) => bulge)
  )
  polyline.normal = { x: 0, y: 0, z }
  return polyline
}

const KINDS: Array<[string, Create]> = [
  ['LWPOLYLINE', lwpolyline],
  ['POLYLINE', polyline2d]
]

/** A polyline with the normal -Z and its twin with the normal +Z. */
function twins(create: Create): [AcDbCurve, AcDbCurve] {
  return [create(SHAPE, ELEVATION, -1), create(mirrored(SHAPE), -ELEVATION, 1)]
}

function snap(curve: AcDbCurve, mode: AcDbOsnapMode, pick: AcGePoint3dLike) {
  const points: AcGePoint3dLike[] = []
  curve.subGetOsnapPoints(mode, pick, pick, points)
  return points
}

function expectSamePoints(
  actual: AcGePoint3dLike[],
  expected: AcGePoint3dLike[]
) {
  expect(actual).toHaveLength(expected.length)
  actual.forEach((point, i) => {
    expect(point.x).toBeCloseTo(expected[i].x, 8)
    expect(point.y).toBeCloseTo(expected[i].y, 8)
    expect(point.z).toBeCloseTo(expected[i].z, 8)
  })
}

function wcsVertices(polyline: AcDbPolyline) {
  const points: AcGePoint3d[] = []
  for (let i = 0; i < polyline.numberOfVertices; i++) {
    points.push(polyline.getPoint3dAt(i))
  }
  return points
}

describe.each(KINDS)('%s with the normal (0,0,-1)', (_name, create) => {
  it('snaps to the nearest point in WCS', () => {
    const [polyline] = twins(create)
    // The first segment runs from (-1,0,-5) to (-3,0,-5) in WCS.
    expectSamePoints(
      snap(polyline, AcDbOsnapMode.Nearest, { x: -2, y: 1, z: -5 }),
      [{ x: -2, y: 0, z: -5 }]
    )
  })

  // Both tangent points of a circle are as far from the pick point, so the
  // tangent picks see only one of them on the arc.
  it.each([
    ['nearest', AcDbOsnapMode.Nearest, [-2, 1, -5, 1.5, -4.5, -1]],
    ['perpendicular', AcDbOsnapMode.Perpendicular, [-2, 1, -5, 1.5]],
    ['tangent', AcDbOsnapMode.Tangent, [-4.5, -1, -4.5, 3]]
  ])('matches its +Z twin for %s snaps', (_mode, mode, picks) => {
    const [polyline, twin] = twins(create)
    for (let i = 0; i < picks.length; i += 2) {
      const pick = { x: picks[i], y: picks[i + 1], z: -ELEVATION }
      const expected = snap(twin, mode, pick)
      expect(expected).toHaveLength(1)
      expectSamePoints(snap(polyline, mode, pick), expected)
    }
  })

  it.each([
    ['above', { x: -2, y: 1, z: -5 }],
    ['below', { x: -2, y: -1, z: -5 }]
  ])('offsets towards a point %s it like its +Z twin', (_side, point) => {
    const [polyline, twin] = twins(create)
    const offset = (curve: AcDbCurve) => {
      const side = curve.getOffsetSideAtPoint(point)
      const [result] = curve.getOffsetCurves(side * 0.5) as AcDbPolyline[]
      return result
    }
    const result = offset(polyline)
    expect(result.normal).toMatchObject({ x: 0, y: 0, z: -1 })
    expect(result.elevation).toBe(ELEVATION)
    const expected = wcsVertices(offset(twin))
    // The first segment runs from (-1,0,-5) to (-3,0,-5) in WCS.
    expectSamePoints([expected[0]], [{ x: -1, y: point.y * 0.5, z: -5 }])
    expectSamePoints(wcsVertices(result), expected)
  })
})
