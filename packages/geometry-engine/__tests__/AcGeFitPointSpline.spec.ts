import {
  AcGeKnotParameterizationType,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGeSpline3d
} from '../src'

type Xy = [number, number]

const toPoints = (list: Xy[]) => list.map(([x, y]) => ({ x, y, z: 0 }))

function fit(
  points: Xy[],
  startTangent?: Xy,
  endTangent?: Xy,
  knotParam: AcGeKnotParameterizationType = 'Chord'
): AcGeSpline3d {
  const spline = AcGeSpline3d.fromFitPoints(
    toPoints(points),
    knotParam,
    3,
    false,
    startTangent && toPoints([startTangent])[0],
    endTangent && toPoints([endTangent])[0]
  )
  expect(spline).not.toBeNull()
  return spline!
}

function expectPoints(actual: AcGePoint3dLike[], expected: Xy[], digits = 9) {
  expect(actual).toHaveLength(expected.length)
  expected.forEach(([x, y], i) => {
    expect(actual[i].x).toBeCloseTo(x, digits)
    expect(actual[i].y).toBeCloseTo(y, digits)
    expect(actual[i].z).toBeCloseTo(0, digits)
  })
}

/**
 * SPLINE entities of DXF files in the test data of LibreDWG. The files store
 * the control points and knots together with the fit points.
 */
const dxfSplines = [
  {
    name: 'no tangents (2000/TS1.dxf, 225)',
    points: [
      [25.62621049725817, 12.37189999821604],
      [25.62621049725817, 15.76702556299918],
      [28.75808309486052, 13.34446201823445],
      [29.62509858381896, 16.52739227801822],
      [31.65932345994084, 14.49316740189634]
    ] as Xy[],
    controlPoints: [
      [25.62621049725817, 12.37189999821604],
      [25.34885040204111, 14.12682716616591],
      [24.74802648620394, 17.92839138264598],
      [29.5336468321851, 10.72643392370707],
      [29.05477696649714, 18.25518476135446],
      [30.83162019051585, 15.68870531066294],
      [31.65932345994084, 14.49316740189634]
    ] as Xy[],
    knots: [3.395125564783143, 7.354600289545956, 10.65350327337877],
    chord: 13.53033168210706
  },
  {
    name: 'three points (2018/Dynblocks.dxf, BD31)',
    points: [
      [-0.813227418810129, 0.2112191587584675],
      [-0.9233206883072853, 0.3861872703200788],
      [-0.9747296262066811, 0.6974653476281674]
    ] as Xy[],
    controlPoints: [
      [-0.813227418810129, 0.2112191587584675],
      [-0.8549662927869439, 0.2676290920387539],
      [-0.9604058639024939, 0.4101302810989598],
      [-0.9693350879702008, 0.5892507619518695],
      [-0.9747296262066811, 0.6974653476281674]
    ] as Xy[],
    knots: [0.2067229258016873],
    chord: 0.5222176489090069
  },
  {
    name: 'both tangents (example_2018.dxf, 16E)',
    points: [
      [-1160.70828949499, 1466.29959801825],
      [-803.2584206390579, 1216.773557430618],
      [-1263.536333621469, 1021.066859620477],
      [-1297.812348330295, 1896.854333640411],
      [-1493.675290112675, 1867.498328089189],
      [-1449.606128933269, 1436.943592467027]
    ] as Xy[],
    startTangent: [-0.8122360233169471, -0.5833289315868635] as Xy,
    endTangent: [-0.0360413721468526, -0.9993502986909906] as Xy,
    controlPoints: [
      [-1160.70828949499, 1466.29959801825],
      [-1278.733898858219, 1381.536363400083],
      [-393.9544459252916, 1231.131526494542],
      [-1793.156271927829, 719.5692228288901],
      [-936.5505143705686, 1967.430418368798],
      [-1656.363244849998, 1879.620298503901],
      [-1444.406509911975, 1581.117926364117],
      [-1449.606128933269, 1436.943592467027]
    ] as Xy[],
    knots: [
      435.9284960592313, 936.0853402063389, 1812.54329403786, 2010.593961861958
    ],
    chord: 2443.398157005357
  }
]

describe('open cubic through fit points with chord length knots', () => {
  it.each(dxfSplines)(
    'has the control points and knots stored in the DXF: $name',
    ({ points, startTangent, endTangent, controlPoints, knots, chord }) => {
      const spline = fit(points, startTangent, endTangent)

      expect(spline.degree).toBe(3)
      expectPoints(spline.controlPoints, controlPoints)
      const expectedKnots = [0, 0, 0, 0, ...knots, ...Array(4).fill(chord)]
      expect(spline.knots).toHaveLength(expectedKnots.length)
      expectedKnots.forEach((knot, i) => {
        expect(spline.knots[i] * chord).toBeCloseTo(knot, 9)
      })
    }
  )

  // Worked out by hand. The chord is 3, so with the slope S at an end the next
  // control point is one unit of S away, and a natural end has the slope
  // (3 * (Q1 - Q0) / 3 - S) / 2, where S is the slope at the other end.
  it.each<[string, Xy | undefined, Xy | undefined, Xy[]]>([
    [
      'start',
      [0, 1],
      undefined,
      [
        [0, 0],
        [0, 1],
        [1.5, 0.5],
        [3, 0]
      ]
    ],
    [
      'end',
      undefined,
      [0, 1],
      [
        [0, 0],
        [1.5, -0.5],
        [3, -1],
        [3, 0]
      ]
    ]
  ])(
    'has a natural end where only the %s has a tangent',
    (_, startTangent, endTangent, controlPoints) => {
      const line: Xy[] = [
        [0, 0],
        [3, 0]
      ]
      expectPoints(
        fit(line, startTangent, endTangent).controlPoints,
        controlPoints
      )
    }
  )

  it('takes only the direction of a tangent and ignores a zero one', () => {
    const { points, startTangent, endTangent, controlPoints } = dxfSplines[2]
    const longer = startTangent!.map(value => value * 7) as Xy
    expectPoints(fit(points, longer, endTangent).controlPoints, controlPoints)

    const natural = dxfSplines[0]
    const spline = new AcGeSpline3d(
      toPoints(natural.points),
      'Chord',
      3,
      false,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 }
    )
    expectPoints(spline.controlPoints, natural.controlPoints)
  })

  it('is a straight line through two points', () => {
    expectPoints(
      fit([
        [0, 0],
        [3, 6]
      ]).controlPoints,
      [
        [0, 0],
        [1, 2],
        [2, 4],
        [3, 6]
      ]
    )
  })

  it.each([4, 5])(
    'lowers degree %i to the cubic when there are too few points',
    declaredDegree => {
      const { points, controlPoints } = dxfSplines[1]
      const spline = AcGeSpline3d.fromFitPoints(
        toPoints(points),
        'Chord',
        declaredDegree,
        false
      )

      expect(spline!.degree).toBe(3)
      expectPoints(spline!.controlPoints, controlPoints)
    }
  )

  it('skips repeated fit points', () => {
    const { points, controlPoints } = dxfSplines[0]
    const repeated = points.flatMap(point => [point, point])
    const spline = fit(repeated)

    expectPoints(spline.controlPoints, controlPoints)
    expect(spline.fitPoints).toHaveLength(repeated.length)
  })

  // Expected values computed separately with 60 digits
  it('handles very short segments at either end', () => {
    const points: Xy[] = [
      [0, 0],
      [0.001, 0],
      [0.001, 0.001],
      [0.002, 0.001],
      [100000, 0]
    ]
    const controlPoints: Xy[] = [
      [0, 0],
      [0.000444444444481, -0.000111111111148],
      [0.00133333333344, -0.000333333333444],
      [0.000666666666222, 0.00133333333378],
      [44444.4451815, -11111.1098481],
      [72222.2227296, -5555.5548963],
      [100000, 0]
    ]

    expectPoints(fit(points).controlPoints, controlPoints, 6)
    expectPoints(
      fit(points.reverse()).controlPoints,
      controlPoints.reverse(),
      3
    )
  })

  it('keeps the curve when it is cloned, scaled and edited by grips', () => {
    const { points, startTangent, endTangent, controlPoints } = dxfSplines[2]
    const spline = fit(points, startTangent, endTangent).clone()

    spline.moveGripPointsAt([2], { x: 50, y: -20, z: 0 })
    spline.moveGripPointsAt([2], { x: -50, y: 20, z: 0 })
    expectPoints(spline.controlPoints, controlPoints, 8)

    const matrix = new AcGeMatrix3d().makeScale(0.5, 0.5, 0.5)
    const scaled = controlPoints.map(([x, y]) => {
      const point = new AcGePoint3d(x, y, 0).applyMatrix4(matrix)
      return [point.x, point.y] as Xy
    })
    expectPoints(spline.transform(matrix).controlPoints, scaled, 8)
  })
})
