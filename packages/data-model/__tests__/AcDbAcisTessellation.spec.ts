import {
  acdbBuildAcisModel,
  acdbTessellateAcisGeometry
} from '../src/acis/index.js'
import {
  AcDbAcisSabTag,
  type AcDbAcisSabHeader,
  type AcDbAcisSabRecord,
  type AcDbAcisSabToken
} from '../src/acis/AcDbAcisSab.js'

const header: AcDbAcisSabHeader = {
  signature: 'ASM BinaryFile4',
  version: 4,
  numRecords: 0,
  numEntities: 0,
  flags: 0,
  productId: '',
  acisVersion: '',
  creationDate: '',
  unitsInMm: 1,
  resTol: 1e-6,
  norTol: 1e-10
}

function record(
  type: string,
  values: readonly AcDbAcisSabToken[] = []
): AcDbAcisSabRecord {
  return {
    type,
    tokens: [{ tag: AcDbAcisSabTag.EntityType, value: type }, ...values]
  }
}

function pointer(value: number): AcDbAcisSabToken {
  return { tag: AcDbAcisSabTag.Pointer, value }
}

function vector(
  tag: number,
  value: readonly [number, number, number]
): AcDbAcisSabToken {
  return { tag, value }
}

function double(value: number): AcDbAcisSabToken {
  return { tag: AcDbAcisSabTag.Double, value }
}

function boolean(value: boolean): AcDbAcisSabToken {
  return {
    tag: value ? AcDbAcisSabTag.BoolTrue : AcDbAcisSabTag.BoolFalse,
    value
  }
}

function cylinderModel() {
  const records = new Array<AcDbAcisSabRecord>(19)
  records[0] = record('body')
  records[1] = record('plane-surface', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, -1]),
    vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0])
  ])
  records[2] = record('cone-surface', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
    vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0]),
    double(1),
    double(0),
    double(1)
  ])
  records[3] = record('plane-surface', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 2]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
    vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0])
  ])
  records[4] = record('ellipse-curve', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, -1]),
    vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0]),
    double(1)
  ])
  records[5] = record('ellipse-curve', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 2]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
    vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0]),
    double(1)
  ])
  records[6] = record('edge', [double(0), double(Math.PI * 2), pointer(4)])
  records[7] = record('edge', [double(0), double(Math.PI * 2), pointer(5)])
  records[8] = record('coedge', [
    pointer(8),
    pointer(8),
    pointer(8),
    pointer(6),
    pointer(9)
  ])
  records[9] = record('loop', [pointer(8), pointer(10)])
  records[10] = record('face', [pointer(9), pointer(1)])
  records[11] = record('coedge', [
    pointer(11),
    pointer(11),
    pointer(11),
    pointer(6),
    pointer(12)
  ])
  records[12] = record('loop', [pointer(11), pointer(14), pointer(15)])
  records[13] = record('coedge', [
    pointer(13),
    pointer(13),
    pointer(13),
    pointer(7),
    pointer(14)
  ])
  records[14] = record('loop', [pointer(13), pointer(15)])
  records[15] = record('face', [pointer(12), pointer(2)])
  records[16] = record('coedge', [
    pointer(16),
    pointer(16),
    pointer(16),
    pointer(7),
    pointer(17)
  ])
  records[17] = record('loop', [pointer(16), pointer(18)])
  records[18] = record('face', [pointer(17), pointer(3)])

  return acdbBuildAcisModel({ header, records })
}

function annularPlaneModel() {
  const records = new Array<AcDbAcisSabRecord>(11)
  records[0] = record('body')
  records[1] = record('plane-surface', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
    vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0])
  ])
  records[2] = record('ellipse-curve', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
    vector(AcDbAcisSabTag.DirectionVec, [2, 0, 0]),
    double(1)
  ])
  records[3] = record('ellipse-curve', [
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
    vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0]),
    double(1)
  ])
  records[4] = record('edge', [double(0), double(Math.PI * 2), pointer(2)])
  records[5] = record('edge', [double(0), double(Math.PI * 2), pointer(3)])
  records[6] = record('coedge', [
    pointer(6),
    pointer(6),
    pointer(6),
    pointer(4),
    pointer(7)
  ])
  records[7] = record('loop', [pointer(6), pointer(9), pointer(10)])
  records[8] = record('coedge', [
    pointer(8),
    pointer(8),
    pointer(8),
    pointer(5),
    pointer(9)
  ])
  records[9] = record('loop', [pointer(8), pointer(10)])
  records[10] = record('face', [pointer(7), pointer(1)])
  return acdbBuildAcisModel({ header, records })
}

function conePatchModel(axisLength = 1, topRadius = 1) {
  const records: AcDbAcisSabRecord[] = [record('body')]
  const addRecord = (value: AcDbAcisSabRecord) => records.push(value) - 1
  const surfaceIndex = addRecord(
    record('cone-surface', [
      vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
      vector(AcDbAcisSabTag.DirectionVec, [0, 0, axisLength]),
      vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0]),
      double(1),
      double(0),
      double(1)
    ])
  )
  const bottomCurve = addRecord(
    record('ellipse-curve', [
      vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
      vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
      vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0]),
      double(1)
    ])
  )
  const topCurve = addRecord(
    record('ellipse-curve', [
      vector(AcDbAcisSabTag.LocationVec, [0, 0, 2]),
      vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
      vector(AcDbAcisSabTag.DirectionVec, [topRadius, 0, 0]),
      double(1)
    ])
  )
  const points = [
    [1, 0, 0],
    [0, 1, 0],
    [topRadius, 0, 2],
    [0, topRadius, 2]
  ] as const
  const vertexIndices = points.map(point => {
    const pointIndex = addRecord(
      record('point', [vector(AcDbAcisSabTag.LocationVec, point)])
    )
    return addRecord(record('vertex', [pointer(pointIndex)]))
  })
  const bottomArc = addRecord(
    record('edge', [double(0), double(Math.PI / 2), pointer(bottomCurve)])
  )
  const topArc = addRecord(
    record('edge', [double(0), double(Math.PI / 2), pointer(topCurve)])
  )
  const verticalCurves = [
    addRecord(
      record('straight-curve', [
        vector(AcDbAcisSabTag.LocationVec, [0, 1, 0]),
        vector(AcDbAcisSabTag.DirectionVec, [0, 0, 2])
      ])
    ),
    addRecord(
      record('straight-curve', [
        vector(AcDbAcisSabTag.LocationVec, [1, 0, 0]),
        vector(AcDbAcisSabTag.DirectionVec, [0, 0, 2])
      ])
    )
  ]
  const verticalEdges = [
    addRecord(
      record('edge', [
        pointer(vertexIndices[1]!),
        pointer(vertexIndices[3]!),
        pointer(verticalCurves[0]!)
      ])
    ),
    addRecord(
      record('edge', [
        pointer(vertexIndices[0]!),
        pointer(vertexIndices[2]!),
        pointer(verticalCurves[1]!)
      ])
    )
  ]

  const coedgeStart = records.length
  const loopIndex = coedgeStart + 4
  const faceIndex = loopIndex + 1
  const edges = [bottomArc, verticalEdges[0]!, topArc, verticalEdges[1]!]
  const senses = [true, true, false, false]
  for (let i = 0; i < edges.length; i++) {
    records.push(
      record('coedge', [
        pointer(coedgeStart + ((i + 1) % edges.length)),
        pointer(coedgeStart + ((i + edges.length - 1) % edges.length)),
        pointer(-1),
        pointer(edges[i]!),
        pointer(loopIndex),
        boolean(senses[i]!)
      ])
    )
  }
  records.push(record('loop', [pointer(coedgeStart), pointer(faceIndex)]))
  records.push(record('face', [pointer(loopIndex), pointer(surfaceIndex)]))
  return acdbBuildAcisModel({ header, records })
}

function rotationalSplinePatchModel(
  topRadius = 1,
  subtype = 'straight',
  options: {
    direction?: readonly [number, number, number]
    profileBounds?: readonly [number | null, number | null]
  } = {}
) {
  const direction = options.direction ?? ([0, 0, 1] as const)
  const profileBounds = options.profileBounds ?? ([null, null] as const)
  const model = conePatchModel(1, topRadius)
  const records = model.nodes.map(node => node.record)
  const profileEndpoints = profileBounds.flatMap(bound =>
    bound === null ? [boolean(false)] : [boolean(true), double(bound)]
  )
  records[1] = record('spline-surface', [
    { tag: AcDbAcisSabTag.SubtypeStart, value: 1 },
    { tag: AcDbAcisSabTag.EntityType, value: 'rot_spl_sur' },
    { tag: AcDbAcisSabTag.Int, value: 20900 },
    { tag: AcDbAcisSabTag.EntityType, value: subtype },
    vector(AcDbAcisSabTag.LocationVec, [1, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, direction),
    ...profileEndpoints,
    vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
    vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
    { tag: AcDbAcisSabTag.SubtypeEnd, value: 1 }
  ])
  return acdbBuildAcisModel({ header, records })
}

function rotationalSplineFullTurnModel() {
  const model = rotationalSplinePatchModel()
  const records = model.nodes.map(node => node.record)
  const face = model.nodesOfType('face')[0]!
  const loop = face.refs.find(ref => ref?.type === 'loop')!
  const first = loop.refs.find(ref => ref?.type === 'coedge')!
  const second = first.refs.find(ref => ref?.type === 'coedge')!
  const third = second.refs.find(ref => ref?.type === 'coedge')!
  const fourth = third.refs.find(ref => ref?.type === 'coedge')!
  for (const coedge of [first, third]) {
    const edge = coedge.refs.find(ref => ref?.type === 'edge')!
    records[edge.index] = {
      ...edge.record,
      tokens: edge.record.tokens.map(token =>
        token.tag === AcDbAcisSabTag.Double && token.value === Math.PI / 2
          ? double(Math.PI * 2)
          : token
      )
    }
  }
  const oldSeam = second.refs.find(ref => ref?.type === 'edge')!
  const seam = fourth.refs.find(ref => ref?.type === 'edge')!
  records[second.index] = {
    ...second.record,
    tokens: second.record.tokens.map(token =>
      token.tag === AcDbAcisSabTag.Pointer && token.value === oldSeam.index
        ? pointer(seam.index)
        : token.tag === AcDbAcisSabTag.BoolTrue
          ? boolean(false)
          : token
    )
  }
  return acdbBuildAcisModel({ header, records })
}

function skewRotationalSplinePatchModel() {
  const model = rotationalSplinePatchModel()
  const records = model.nodes.map(node => node.record)
  const surface = model.nodesOfType('spline-surface')[0]!
  const direction = surface.record.tokens.findIndex(
    token => token.tag === AcDbAcisSabTag.DirectionVec
  )
  const surfaceTokens = [...surface.record.tokens]
  surfaceTokens[direction] = vector(AcDbAcisSabTag.DirectionVec, [1, 1, 2])
  records[surface.index] = { ...surface.record, tokens: surfaceTokens }

  const ellipses = model.nodesOfType('ellipse-curve')
  const topCurve = ellipses[1]!
  const topTokens = [...topCurve.record.tokens]
  const axes = topTokens
    .map((token, index) =>
      token.tag === AcDbAcisSabTag.DirectionVec ? index : -1
    )
    .filter(index => index >= 0)
  topTokens[axes[1]!] = vector(AcDbAcisSabTag.DirectionVec, [
    Math.sqrt(5),
    0,
    0
  ])
  records[topCurve.index] = { ...topCurve.record, tokens: topTokens }
  const topEdge = model
    .nodesOfType('edge')
    .find(node => node.refs.some(ref => ref?.index === topCurve.index))!
  const angle = Math.atan2(1, 2)
  const bounds = [angle, angle + Math.PI / 2]
  let bound = 0
  records[topEdge.index] = {
    ...topEdge.record,
    tokens: topEdge.record.tokens.map(token =>
      token.tag === AcDbAcisSabTag.Double ? double(bounds[bound++]!) : token
    )
  }
  const points = model.nodesOfType('point')
  for (const [index, position] of [
    [2, [2, 1, 2]],
    [3, [-1, 2, 2]]
  ] as const) {
    const node = points[index]!
    records[node.index] = record('point', [
      vector(AcDbAcisSabTag.LocationVec, position)
    ])
  }
  return acdbBuildAcisModel({ header, records })
}

function concavePlaneModel(
  firstCurveType = 'straight-curve',
  points: readonly (readonly [number, number, number])[] = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 1, 0],
    [1, 1, 0],
    [1, 4, 0],
    [0, 4, 0]
  ],
  firstCurveTokens?: readonly AcDbAcisSabToken[],
  firstBounds?: readonly [number, number]
) {
  const records: AcDbAcisSabRecord[] = [record('body')]
  const planeIndex =
    records.push(
      record('plane-surface', [
        vector(AcDbAcisSabTag.LocationVec, [0, 0, 0]),
        vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
        vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0])
      ])
    ) - 1
  const vertexIndices: number[] = []
  for (const point of points) {
    const pointIndex =
      records.push(
        record('point', [vector(AcDbAcisSabTag.LocationVec, point)])
      ) - 1
    vertexIndices.push(
      records.push(record('vertex', [pointer(pointIndex)])) - 1
    )
  }

  const edgeIndices = points.map((point, index) => {
    const nextPoint = points[(index + 1) % points.length]!
    const curveIndex =
      records.push(
        record(
          index === 0 ? firstCurveType : 'straight-curve',
          index === 0 && firstCurveTokens
            ? firstCurveTokens
            : [
                vector(AcDbAcisSabTag.LocationVec, point),
                vector(AcDbAcisSabTag.DirectionVec, [
                  nextPoint[0] - point[0],
                  nextPoint[1] - point[1],
                  nextPoint[2] - point[2]
                ])
              ]
        )
      ) - 1
    return (
      records.push(
        record('edge', [
          ...(index === 0 && firstBounds ? firstBounds.map(double) : []),
          pointer(vertexIndices[index]!),
          pointer(vertexIndices[(index + 1) % points.length]!),
          pointer(curveIndex)
        ])
      ) - 1
    )
  })

  const coedgeStart = records.length
  const loopIndex = coedgeStart + points.length
  const faceIndex = loopIndex + 1
  edgeIndices.forEach((edgeIndex, index) => {
    records.push(
      record('coedge', [
        pointer(coedgeStart + ((index + 1) % points.length)),
        pointer(coedgeStart + ((index + points.length - 1) % points.length)),
        pointer(-1),
        pointer(edgeIndex),
        pointer(loopIndex)
      ])
    )
  })
  records.push(record('loop', [pointer(coedgeStart), pointer(faceIndex)]))
  records.push(record('face', [pointer(loopIndex), pointer(planeIndex)]))

  return acdbBuildAcisModel({ header, records })
}

function quadraticSpline(): AcDbAcisSabToken[] {
  return [
    { tag: AcDbAcisSabTag.EntityType, value: 'exact_int_cur' },
    { tag: AcDbAcisSabTag.Int, value: 20900 },
    { tag: AcDbAcisSabTag.Enum, value: 0 },
    { tag: AcDbAcisSabTag.EntityType, value: 'nubs' },
    { tag: AcDbAcisSabTag.Int, value: 2 },
    { tag: AcDbAcisSabTag.Enum, value: 0 },
    { tag: AcDbAcisSabTag.Int, value: 2 },
    double(0),
    { tag: AcDbAcisSabTag.Int, value: 2 },
    double(1),
    { tag: AcDbAcisSabTag.Int, value: 2 },
    ...[0, 0, 0, 2, -2, 0, 4, 0, 0].map(double),
    { tag: AcDbAcisSabTag.SubtypeEnd, value: 1 }
  ]
}

/** DWG SAB streams omit the integer after `exact_int_cur` / `par_int_cur`. */
function dwgQuadraticSpline(
  procedure: 'exact_int_cur' | 'par_int_cur' = 'exact_int_cur'
): AcDbAcisSabToken[] {
  return [
    { tag: AcDbAcisSabTag.EntityType, value: procedure },
    { tag: AcDbAcisSabTag.Enum, value: 0 },
    { tag: AcDbAcisSabTag.EntityType, value: 'nubs' },
    { tag: AcDbAcisSabTag.Int, value: 2 },
    { tag: AcDbAcisSabTag.Enum, value: 0 },
    { tag: AcDbAcisSabTag.Int, value: 2 },
    double(0),
    { tag: AcDbAcisSabTag.Int, value: 2 },
    double(1),
    { tag: AcDbAcisSabTag.Int, value: 2 },
    ...[0, 0, 0, 2, -2, 0, 4, 0, 0].map(double),
    { tag: AcDbAcisSabTag.SubtypeEnd, value: 1 }
  ]
}

/**
 * Rational quarter-circle stored as xyzw. Grouping those doubles as xyz triples
 * shifts every interior control point and draws stray chords.
 */
function quarterCircleNurbs(): AcDbAcisSabToken[] {
  const w = Math.SQRT1_2
  return [
    { tag: AcDbAcisSabTag.EntityType, value: 'exact_int_cur' },
    { tag: AcDbAcisSabTag.Enum, value: 0 },
    { tag: AcDbAcisSabTag.EntityType, value: 'nurbs' },
    { tag: AcDbAcisSabTag.Int, value: 2 },
    { tag: AcDbAcisSabTag.Enum, value: 0 },
    { tag: AcDbAcisSabTag.Int, value: 2 },
    double(0),
    { tag: AcDbAcisSabTag.Int, value: 3 },
    double(1),
    { tag: AcDbAcisSabTag.Int, value: 3 },
    ...[1, 0, 0, 1, 1, 1, 0, w, 0, 1, 0, 1].map(double),
    { tag: AcDbAcisSabTag.SubtypeEnd, value: 1 }
  ]
}

describe('ACIS face tessellation', () => {
  it('evaluates a trimmed spline edge instead of joining its control points', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [1, -0.75, 0],
          [3, -0.75, 0],
          [3, 4, 0],
          [1, 4, 0]
        ],
        quadraticSpline(),
        [0.25, 0.75]
      ),
      { segments: 8 }
    )

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
    const points = mesh.triangles[0]!.positions
    expect(
      points.some(
        point => Math.abs(point[0] - 2) < 1e-8 && Math.abs(point[1] + 1) < 1e-8
      )
    ).toBe(true)
    expect(points.some(point => point[1] < -1.01)).toBe(false)
  })

  it('preserves fallback when spline trims or knots are invalid', () => {
    const points = [
      [1, -0.75, 0],
      [3, -0.75, 0],
      [3, 4, 0],
      [1, 4, 0]
    ] as const
    const invalid = quadraticSpline()
    invalid[9] = { tag: AcDbAcisSabTag.Int, value: 0 }
    for (const [tokens, bounds] of [
      [quadraticSpline(), undefined],
      [quadraticSpline(), [-1, 1] as const],
      [invalid, [0.25, 0.75] as const]
    ] as const) {
      const mesh = acdbTessellateAcisGeometry(
        concavePlaneModel('intcurve-curve', points, tokens, bounds)
      )
      expect(mesh.triangles).toHaveLength(0)
      expect(mesh.diagnostics).toContainEqual(
        expect.stringContaining('invalid plane boundary loop')
      )
    }
  })

  it('orients a spline to the edge vertices before applying coedge sense', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [3, -0.75, 0],
          [1, -0.75, 0],
          [1, 4, 0],
          [3, 4, 0]
        ],
        quadraticSpline(),
        [0.25, 0.75]
      ),
      { segments: 8 }
    )
    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
  })

  it('evaluates ACIS reversed-edge spline params via C(-t)', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [3, -0.75, 0],
          [1, -0.75, 0],
          [1, 4, 0],
          [3, 4, 0]
        ],
        quadraticSpline(),
        [-0.75, -0.25]
      ),
      { segments: 8 }
    )

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
    const points = mesh.triangles[0]!.positions
    expect(
      points.some(
        point => Math.abs(point[0] - 2) < 1e-8 && Math.abs(point[1] + 1) < 1e-8
      )
    ).toBe(true)
  })

  it('accepts a complete endpoint knot vector', () => {
    const spline = quadraticSpline()
    spline[8] = { tag: AcDbAcisSabTag.Int, value: 3 }
    spline[10] = { tag: AcDbAcisSabTag.Int, value: 3 }
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [1, -0.75, 0],
          [3, -0.75, 0],
          [3, 4, 0],
          [1, 4, 0]
        ],
        spline,
        [0.25, 0.75]
      ),
      { segments: 8 }
    )
    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
  })

  it('evaluates a DWG nubs intcurve that omits the procedure integer', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [1, -0.75, 0],
          [3, -0.75, 0],
          [3, 4, 0],
          [1, 4, 0]
        ],
        dwgQuadraticSpline(),
        [0.25, 0.75]
      ),
      { segments: 8 }
    )

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
  })

  it('evaluates a par_int_cur nubs intcurve', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [1, -0.75, 0],
          [3, -0.75, 0],
          [3, 4, 0],
          [1, 4, 0]
        ],
        dwgQuadraticSpline('par_int_cur'),
        [0.25, 0.75]
      ),
      { segments: 8 }
    )

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
  })

  it('evaluates a rational nurbs intcurve from xyzw control points', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 0]
        ],
        quarterCircleNurbs(),
        [0, 1]
      ),
      { segments: 8 }
    )

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
    const points = mesh.triangles[0]!.positions
    const mid = Math.SQRT1_2
    expect(
      points.some(
        point =>
          Math.abs(point[0] - mid) < 1e-6 && Math.abs(point[1] - mid) < 1e-6
      )
    ).toBe(true)
    expect(
      points.some(
        point =>
          Math.abs(point[0] - 0.75) < 1e-6 && Math.abs(point[1] - 0.75) < 1e-6
      )
    ).toBe(false)
  })

  it('does not fill a spline boundary that leaves its face plane', () => {
    const spline = quadraticSpline()
    spline[16] = double(1)
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel(
        'intcurve-curve',
        [
          [0, 0, 0],
          [4, 0, 0],
          [4, 4, 0],
          [0, 4, 0]
        ],
        spline,
        [0, 1]
      ),
      { segments: 8 }
    )
    expect(mesh.triangles).toHaveLength(0)
    expect(mesh.diagnostics.length).toBeGreaterThan(0)
  })

  it('does not fill a face whose boundary curve is unsupported', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel('unsupported-curve')
    )
    expect(mesh.triangles).toHaveLength(0)
    expect(mesh.diagnostics.length).toBeGreaterThan(0)
  })

  it('does not fill a self-intersecting planar boundary', () => {
    const mesh = acdbTessellateAcisGeometry(
      concavePlaneModel('straight-curve', [
        [0, 0, 0],
        [4, 4, 0],
        [0, 4, 0],
        [4, 0, 0],
        [5, 4, 0]
      ])
    )
    expect(mesh.triangles).toHaveLength(0)
    expect(mesh.diagnostics.length).toBeGreaterThan(0)
  })

  it('tessellates cylinder caps and side into outward-facing triangles', () => {
    const model = cylinderModel()
    const mesh = acdbTessellateAcisGeometry(model, {
      segments: 24
    })

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(3)
    expect(mesh.triangles[0]!.triangles.length).toBe(22)
    expect(mesh.triangles[1]!.triangles.length).toBe(48)
    expect(mesh.triangles[2]!.triangles.length).toBe(22)

    const side = mesh.triangles[1]!
    const [a, b, c] = side.triangles[0]!
    const p0 = side.positions[a]!
    const p1 = side.positions[b]!
    const p2 = side.positions[c]!
    const ab = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
    const ac = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]
    const normal = [
      ab[1]! * ac[2]! - ab[2]! * ac[1]!,
      ab[2]! * ac[0]! - ab[0]! * ac[2]!,
      ab[0]! * ac[1]! - ab[1]! * ac[0]!
    ]
    const center = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3]
    expect(normal[0]! * center[0]! + normal[1]! * center[1]!).toBeGreaterThan(0)
  })

  it('triangulates concave planar boundary loops without filling the notch', () => {
    const mesh = acdbTessellateAcisGeometry(concavePlaneModel())

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
    expect(mesh.triangles[0]!.triangles).toHaveLength(4)
    const area = mesh.triangles[0]!.triangles.reduce((sum, triangle) => {
      const [a, b, c] = triangle.map(
        index => mesh.triangles[0]!.positions[index]!
      )
      return (
        sum +
        Math.abs(
          (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        ) /
          2
      )
    }, 0)
    expect(area).toBeCloseTo(7)
  })

  it('tessellates a planar annulus without filling its inner loop', () => {
    const mesh = acdbTessellateAcisGeometry(annularPlaneModel(), {
      segments: 32
    })

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
    expect(mesh.triangles[0]!.triangles).toHaveLength(64)
    const area = mesh.triangles[0]!.triangles.reduce((sum, triangle) => {
      const [a, b, c] = triangle.map(
        index => mesh.triangles[0]!.positions[index]!
      )
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      return (
        sum +
        Math.hypot(
          ab[1]! * ac[2]! - ab[2]! * ac[1]!,
          ab[2]! * ac[0]! - ab[0]! * ac[2]!,
          ab[0]! * ac[1]! - ab[1]! * ac[0]!
        ) /
          2
      )
    }, 0)
    expect(area).toBeCloseTo(0.5 * 32 * 3 * Math.sin((2 * Math.PI) / 32))
  })

  it('tessellates a cone patch bounded by ellipse arcs and seam edges', () => {
    const mesh = acdbTessellateAcisGeometry(conePatchModel(), {
      segments: 24
    })

    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
    expect(mesh.triangles[0]!.triangles).toHaveLength(48)
  })

  it('tessellates a straight-generator rotational spline within its trim', () => {
    const mesh = acdbTessellateAcisGeometry(rotationalSplinePatchModel(), {
      segments: 24
    })
    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles).toHaveLength(1)
    const face = mesh.triangles[0]!
    expect(face.triangles).toHaveLength(48)
    for (const [x, y, z] of face.positions) {
      expect(Math.hypot(x, y)).toBeCloseTo(1)
      expect(z).toBeGreaterThanOrEqual(0)
      expect(z).toBeLessThanOrEqual(2)
      expect(x).toBeGreaterThanOrEqual(-1e-8)
      expect(y).toBeGreaterThanOrEqual(-1e-8)
    }
  })

  it('keeps fallback for a mismatched trim or unsupported rotational generator', () => {
    for (const model of [
      rotationalSplinePatchModel(2),
      rotationalSplinePatchModel(1, 'ellipse')
    ]) {
      const mesh = acdbTessellateAcisGeometry(model)
      expect(mesh.triangles).toHaveLength(0)
      expect(mesh.diagnostics.length).toBeGreaterThan(0)
    }
  })

  it('parses revision-gated profile endpoints on a straight generator', () => {
    const mesh = acdbTessellateAcisGeometry(
      rotationalSplinePatchModel(1, 'straight', {
        profileBounds: [0, 2]
      }),
      { segments: 16 }
    )
    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles[0]!.triangles).toHaveLength(32)
  })

  it('tessellates a matching tapered rotational spline generator', () => {
    const mesh = acdbTessellateAcisGeometry(
      rotationalSplinePatchModel(2, 'straight', {
        direction: [0.5, 0, 1]
      }),
      { segments: 16 }
    )
    expect(mesh.diagnostics).toEqual([])
    const face = mesh.triangles[0]!
    expect(face.triangles.length).toBeGreaterThan(0)
    const radii = face.positions.map(([x, y]) => Math.hypot(x, y))
    expect(Math.min(...radii)).toBeCloseTo(1)
    expect(Math.max(...radii)).toBeCloseTo(2)
  })

  it('orients rotational spline faces outward', () => {
    const mesh = acdbTessellateAcisGeometry(rotationalSplinePatchModel(), {
      segments: 16
    })
    expect(mesh.diagnostics).toEqual([])
    const face = mesh.triangles[0]!
    for (const [a, b, c] of face.triangles) {
      const p0 = face.positions[a]!
      const p1 = face.positions[b]!
      const p2 = face.positions[c]!
      const ab = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
      const ac = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]
      const nx = ab[1]! * ac[2]! - ab[2]! * ac[1]!
      const ny = ab[2]! * ac[0]! - ab[0]! * ac[2]!
      const x = (p0[0] + p1[0] + p2[0]) / 3
      const y = (p0[1] + p1[1] + p2[1]) / 3
      expect(nx * x + ny * y).toBeGreaterThan(0)
    }
  })

  it('handles a full revolution with the same seam edge used twice', () => {
    const mesh = acdbTessellateAcisGeometry(rotationalSplineFullTurnModel(), {
      segments: 32
    })
    expect(mesh.diagnostics).toEqual([])
    expect(mesh.triangles[0]!.triangles).toHaveLength(64)
    for (const [x, y] of mesh.triangles[0]!.positions) {
      expect(Math.hypot(x, y)).toBeCloseTo(1)
    }
  })

  it('rejects overlapping multi-turn spline boundaries', () => {
    const model = rotationalSplineFullTurnModel()
    const records = model.nodes.map(node => node.record)
    const edge = model
      .nodesOfType('edge')
      .find(node => node.refs.some(ref => ref?.type === 'ellipse-curve'))!
    records[edge.index] = {
      ...edge.record,
      tokens: edge.record.tokens.map(token =>
        token.tag === AcDbAcisSabTag.Double && token.value === Math.PI * 2
          ? double(Math.PI * 4)
          : token
      )
    }
    const mesh = acdbTessellateAcisGeometry(
      acdbBuildAcisModel({ header, records })
    )
    expect(mesh.triangles).toHaveLength(0)
    expect(mesh.diagnostics).toContainEqual(
      expect.stringContaining('unsupported rotational spline arc bounds')
    )
  })

  it('retains the fallback when the body has an unsupported transform', () => {
    const model = rotationalSplinePatchModel()
    const records = model.nodes.map(node => node.record)
    const transform = records.length
    records.push(
      record('transform', [
        vector(AcDbAcisSabTag.DirectionVec, [1, 0, 0]),
        vector(AcDbAcisSabTag.DirectionVec, [0, 1, 0]),
        vector(AcDbAcisSabTag.DirectionVec, [0, 0, 1]),
        vector(AcDbAcisSabTag.LocationVec, [5, 0, 0]),
        double(1)
      ])
    )
    records[0] = record('body', [
      pointer(model.nodesOfType('face')[0]!.index),
      pointer(transform)
    ])
    const mesh = acdbTessellateAcisGeometry(
      acdbBuildAcisModel({ header, records })
    )
    expect(mesh.triangles).toHaveLength(0)
    expect(mesh.diagnostics).toContainEqual(
      expect.stringContaining(
        'unsupported rotational spline layout or body transform'
      )
    )
  })

  it('preserves the skew generator rather than replacing it with a cone', () => {
    const mesh = acdbTessellateAcisGeometry(skewRotationalSplinePatchModel(), {
      segments: 8
    })
    expect(mesh.diagnostics).toEqual([])
    const positions = mesh.triangles[0]!.positions
    const bottom = positions[0]!
    const top = positions[9]!
    expect((bottom[0] + top[0]) / 2).toBeCloseTo(1.5)
    expect((bottom[1] + top[1]) / 2).toBeCloseTo(0.5)
    expect((bottom[2] + top[2]) / 2).toBeCloseTo(1)
  })

  it('orients conical faces outward even with a scaled axis', () => {
    const mesh = acdbTessellateAcisGeometry(conePatchModel(10, 2))
    expect(mesh.diagnostics).toEqual([])
    const face = mesh.triangles[0]!
    for (const [a, b, c] of face.triangles) {
      const p0 = face.positions[a]!
      const p1 = face.positions[b]!
      const p2 = face.positions[c]!
      const ab = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
      const ac = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]
      const nx = ab[1]! * ac[2]! - ab[2]! * ac[1]!
      const ny = ab[2]! * ac[0]! - ab[0]! * ac[2]!
      const x = (p0[0] + p1[0] + p2[0]) / 3
      const y = (p0[1] + p1[1] + p2[1]) / 3
      expect(nx * x + ny * y).toBeGreaterThan(0)
    }
  })
})
