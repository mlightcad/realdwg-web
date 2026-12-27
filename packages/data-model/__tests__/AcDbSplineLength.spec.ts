import { AcGeMatrix3d } from '@mlightcad/geometry-engine'

import * as nurbsUtil from '../../geometry-engine/src/util/AcGeNurbsUtil'
import { AcDbSpline } from '../src/entity/AcDbSpline'

jest.mock('../../geometry-engine/src/util/AcGeNurbsUtil', () => {
  const actual = jest.requireActual(
    '../../geometry-engine/src/util/AcGeNurbsUtil'
  )
  return {
    ...actual,
    acgeCalculateCurveLength: jest.fn(actual.acgeCalculateCurveLength)
  }
})

const integrate = jest.mocked(nurbsUtil.acgeCalculateCurveLength)

const points = [
  { x: 0, y: 0, z: 0 },
  { x: 10, y: 15, z: 0 },
  { x: 20, y: -5, z: 0 },
  { x: 30, y: 10, z: 0 },
  { x: 45, y: 0, z: 0 }
]
const knots = [0, 0, 0, 0, 1, 2, 2, 2, 2]

const lengthOf = (spline: AcDbSpline) => spline.getDistAtParam(spline.endParam)!

describe('AcDbSpline length', () => {
  it('is integrated once for many getPointAtParam calls', () => {
    const spline = new AcDbSpline(points, knots)
    integrate.mockClear()
    for (let i = 0; i <= 100; i++) {
      expect(spline.getPointAtParam(i / 50)).toBeDefined()
    }
    expect(integrate).toHaveBeenCalledTimes(1)
  })

  it('follows edits of the entity', () => {
    const spline = new AcDbSpline(points, knots)
    const length = lengthOf(spline)
    const copy = spline.clone()

    spline.transformBy(new AcGeMatrix3d().makeScale(2, 2, 2))
    expect(lengthOf(spline)).toBeCloseTo(length * 2)

    const scaled = lengthOf(spline)
    spline.subMoveGripPointsAt([1], { x: 0, y: 50, z: 0 })
    expect(lengthOf(spline)).toBeGreaterThan(scaled + 1)

    const open = lengthOf(spline)
    spline.closed = true
    expect(lengthOf(spline)).toBeGreaterThan(open + 1)

    spline.rebuild(points, knots)
    expect(lengthOf(spline)).toBe(length)
    expect(lengthOf(copy as AcDbSpline)).toBe(length)
  })
})
