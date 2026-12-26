import { AcGeMatrix3d, AcGePoint3dLike, AcGeSpline3d } from '../src'
import * as nurbsUtil from '../src/util/AcGeNurbsUtil'

jest.mock('../src/util/AcGeNurbsUtil', () => {
  const actual = jest.requireActual('../src/util/AcGeNurbsUtil')
  return {
    ...actual,
    acgeCalculateCurveLength: jest.fn(actual.acgeCalculateCurveLength)
  }
})

const integrate = jest.mocked(nurbsUtil.acgeCalculateCurveLength)

const points = (): AcGePoint3dLike[] => [
  { x: 0, y: 0, z: 0 },
  { x: 10, y: 15, z: 2 },
  { x: 20, y: -5, z: 0 },
  { x: 30, y: 10, z: 1 },
  { x: 45, y: 0, z: 0 }
]
const knots = [0, 0, 0, 0, 1, 2, 2, 2, 2]

const splines: [string, () => AcGeSpline3d][] = [
  ['control-point', () => new AcGeSpline3d(points(), knots)],
  ['rational', () => new AcGeSpline3d(points(), knots, [1, 3, 0.5, 2, 1])],
  ['fit-point', () => new AcGeSpline3d(points(), 'Chord')],
  [
    'fit-point with tangents',
    () =>
      new AcGeSpline3d(
        points(),
        'Uniform',
        3,
        false,
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 1, z: 0 }
      )
  ],
  ['closed fit-point', () => new AcGeSpline3d(points(), 'Chord', 3, true)]
]

/** Length of the curve as it is now, integrated without the spline's help. */
const measure = (spline: AcGeSpline3d) =>
  nurbsUtil.acgeCalculateCurveLength(
    spline.degree,
    spline.knots,
    spline.controlPoints.map(p => [p.x, p.y, p.z]),
    spline.weights
  )

describe.each(splines)('length of a %s spline', (_name, create) => {
  it('is integrated once', () => {
    const spline = create()
    integrate.mockClear()
    const length = spline.length
    expect(length).toBeGreaterThan(0)
    for (let i = 0; i < 20; i++) expect(spline.length).toBe(length)
    spline.tessellate()
    spline.getOffsetSamplePath2d(1)
    expect(integrate).toHaveBeenCalledTimes(1)
  })

  const edits: [string, (spline: AcGeSpline3d) => void][] = [
    [
      'transform',
      spline => spline.transform(new AcGeMatrix3d().makeScale(2, 3, 1))
    ],
    [
      'moveGripPointsAt',
      spline => spline.moveGripPointsAt([1, 2], { x: 3, y: 20, z: 0 })
    ],
    [
      'closed',
      spline => {
        spline.closed = !spline.closed
      }
    ]
  ]

  it.each(edits)('follows %s', (_name, edit) => {
    const spline = create()
    const before = spline.length
    edit(spline)
    expect(spline.length).toBe(measure(spline))
    expect(Math.abs(spline.length - before)).toBeGreaterThan(0.1)

    // And once more, now that the edited curve has been measured too.
    edit(spline)
    expect(spline.length).toBe(measure(spline))
  })

  it('is not shared with a clone', () => {
    const spline = create()
    const before = spline.length
    const copy = spline.clone()
    copy.transform(new AcGeMatrix3d().makeScale(2, 2, 2))
    expect(copy.length).toBe(measure(copy))
    expect(copy.length).toBeGreaterThan(before + 1)
    expect(spline.length).toBe(before)
  })

  it('does not depend on arrays handed out by the spline', () => {
    const spline = create()
    const before = spline.length
    const start = spline.startPoint
    spline.knots.fill(0)
    spline.weights.fill(100)
    for (const point of [
      ...spline.controlPoints,
      ...(spline.fitPoints ?? [])
    ]) {
      point.x = point.y = 0
    }
    expect(spline.startPoint).toEqual(start)
    expect(spline.length).toBe(before)
    expect(measure(spline)).toBe(before)
  })
})
