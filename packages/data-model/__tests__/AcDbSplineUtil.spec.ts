import { AcGeSpline3d } from '@mlightcad/geometry-engine'

import { acdbHostApplicationServices } from '../src/base'
import { AcDbDxfFiler } from '../src/base/AcDbDxfFiler'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbSpline } from '../src/entity/AcDbSpline'

describe('AcDbSpline factory methods', () => {
  it('derives degree from knot and control point counts when declared degree is zero', () => {
    const geo = AcGeSpline3d.fromControlPoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 },
        { x: 2, y: 0, z: 0 },
        { x: 3, y: 1, z: 0 }
      ],
      [0, 0, 0, 0, 1, 1, 1, 1],
      undefined,
      0,
      false
    )

    expect(geo).not.toBeNull()
    expect(geo!.degree).toBe(3)
  })

  it('clamps declared degree to available control points', () => {
    const geo = AcGeSpline3d.fromControlPoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 }
      ],
      [0, 0, 0, 0, 1, 1, 1, 1],
      undefined,
      5,
      false
    )

    expect(geo).not.toBeNull()
    expect(geo!.degree).toBe(1)
  })

  it('clamps fit-point degree using tangent constraints', () => {
    const withTangents = AcGeSpline3d.fromFitPoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 10, y: 0, z: 0 }
      ],
      'Uniform',
      3,
      false,
      { x: 1, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 }
    )
    const withoutTangents = AcGeSpline3d.fromFitPoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 10, y: 0, z: 0 }
      ],
      'Uniform',
      3,
      false
    )

    expect(withTangents).not.toBeNull()
    expect(withTangents!.degree).toBe(3)
    expect(withoutTangents).not.toBeNull()
    expect(withoutTangents!.degree).toBe(1)
  })

  it('creates control-point splines with mismatched declared degree', () => {
    const spline = AcDbSpline.fromControlPoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 },
        { x: 2, y: 0, z: 0 },
        { x: 3, y: 1, z: 0 }
      ],
      [0, 0, 0, 0, 1, 1, 1, 1],
      undefined,
      0,
      false
    )

    expect(spline).not.toBeNull()
    expect(spline!.geometricExtents.isEmpty()).toBe(false)
  })

  it('creates fit-point splines with start/end tangents and only two fit points', () => {
    const spline = AcDbSpline.fromFitPoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 10, y: 0, z: 0 }
      ],
      'Uniform',
      3,
      false,
      { x: 1, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 }
    )

    expect(spline).not.toBeNull()
    expect(spline!.geometricExtents.max.x).toBeGreaterThan(0)
  })

  it('falls back from invalid control points to valid fit points', () => {
    const spline = AcDbSpline.fromDwgSpline({
      flag: 0,
      degree: 3,
      numberOfControlPoints: 2,
      numberOfKnots: 8,
      numberOfFitPoints: 4,
      controlPoints: [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 }
      ],
      knots: [0, 0, 0, 0, 1, 1, 1, 1],
      fitPoints: [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 },
        { x: 2, y: 0, z: 0 },
        { x: 3, y: 1, z: 0 }
      ]
    })

    expect(spline).not.toBeNull()
  })

  it('builds from fit points when the declared fit-point count is omitted (#724)', () => {
    const spline = AcDbSpline.fromDwgSpline({
      flag: 0,
      degree: 3,
      numberOfControlPoints: 0,
      numberOfKnots: 0,
      numberOfFitPoints: 0,
      controlPoints: [],
      knots: [],
      fitPoints: [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 },
        { x: 2, y: 0, z: 0 },
        { x: 3, y: 1, z: 0 }
      ]
    })

    expect(spline).not.toBeNull()
    expect(spline!.geometricExtents.max.x).toBeGreaterThan(0)
  })

  describe('SPLINE with fit points only', () => {
    // SPLINE 225 of 2000/TS1 in the test data of LibreDWG. The DWG stores the
    // fit points, the DXF of the same drawing also the control points.
    const fitPoints = [
      { x: 25.62621049725817, y: 12.37189999821604, z: 0 },
      { x: 25.62621049725817, y: 15.76702556299918, z: 0 },
      { x: 28.75808309486052, y: 13.34446201823445, z: 0 },
      { x: 29.62509858381896, y: 16.52739227801822, z: 0 },
      { x: 31.65932345994084, y: 14.49316740189634, z: 0 }
    ]
    const controlPoints = [
      [25.62621049725817, 12.37189999821604],
      [25.34885040204111, 14.12682716616591],
      [24.74802648620394, 17.92839138264598],
      [29.5336468321851, 10.72643392370707],
      [29.05477696649714, 18.25518476135446],
      [30.83162019051585, 15.68870531066294],
      [31.65932345994084, 14.49316740189634]
    ]

    const pairs = (spline: AcDbSpline) => {
      const db = new AcDbDatabase()
      acdbHostApplicationServices().workingDatabase = db
      db.createDefaultData()
      db.tables.blockTable.modelSpace.appendEntity(spline)
      const filer = new AcDbDxfFiler()
      spline.dxfOutFields(filer)
      const lines = filer.toString().trim().split(/\r?\n/)
      return lines.flatMap((line, i) =>
        i % 2 ? [] : [[Number(line), Number(lines[i + 1])]]
      )
    }
    const expectDxfCurve = (spline: AcDbSpline) => {
      const groups = pairs(spline)
      const values = (code: number) =>
        groups.filter(([key]) => key === code).map(([, value]) => value)
      expect(values(10)).toHaveLength(controlPoints.length)
      controlPoints.forEach(([x, y], i) => {
        expect(values(10)[i]).toBeCloseTo(x, 9)
        expect(values(20)[i]).toBeCloseTo(y, 9)
      })
      expect(values(71)).toEqual([3])
      expect(values(70)).toEqual([0])
    }

    // 1064 is the flag in the DXF
    it.each([1064, 0, 8])('is the curve of the DXF, flag %i', flag => {
      const spline = AcDbSpline.fromDwgSpline({
        flag,
        degree: 3,
        numberOfControlPoints: 0,
        numberOfKnots: 0,
        numberOfFitPoints: fitPoints.length,
        controlPoints: [],
        knots: [],
        fitPoints,
        startTangent: { x: 0, y: 0, z: 0 },
        endTangent: { x: 0, y: 0, z: 0 }
      })

      expect(spline).not.toBeNull()
      expectDxfCurve(spline!)
    })

    it('is the same curve when read from DXF', () => {
      const text = [
        [100, 'AcDbSpline', 70, 8, 71, 3, 72, 0, 73, 0, 74, fitPoints.length],
        ...fitPoints.map(({ x, y, z }) => [11, x, 21, y, 31, z]),
        [0, 'EOF']
      ]
        .flat()
        .join('\n')
      const spline = new AcDbSpline()
      spline.dxfInFields(AcDbDxfFiler.fromString(text))

      expectDxfCurve(spline)
    })
  })
})
