import { AcGeMatrix3d, AcGePoint3dLike } from '@mlightcad/geometry-engine'

import { acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbFileType } from '../src/database/AcDbDatabaseConverterManager'
import {
  AcDb2dPolyline,
  AcDb3dPolyline,
  AcDbEntity,
  AcDbPoly2dType,
  AcDbPolyFaceMesh,
  AcDbPolygonMesh,
  AcDbPolyline
} from '../src/entity'

type Groups = Array<string | number>

/** x, y, bulge and vertex flags (group 70). */
type Vertex = [number, number, number?, number?]

const SHAPE: Vertex[] = [
  [1, 0],
  [3, 0, 1],
  [3, 2]
]

function extrusion([x, y, z]: number[]): Groups {
  return [210, x, 220, y, 230, z]
}

function polyline(vertices: Vertex[], header: Groups, z = 0): Groups {
  return [
    ...[0, 'POLYLINE', 8, '0', 66, 1, 10, 0, 20, 0, 30, z],
    ...header,
    ...vertices.flatMap(([x, y, bulge = 0, flag = 0]) => [
      ...[0, 'VERTEX', 8, '0', 10, x, 20, y, 30, z, 42, bulge, 70, flag]
    ]),
    ...[0, 'SEQEND', 8, '0']
  ]
}

function lwpolyline(vertices: Vertex[], header: Groups, z = 0): Groups {
  return [
    ...[0, 'LWPOLYLINE', 100, 'AcDbEntity', 8, '0', 100, 'AcDbPolyline'],
    ...[90, vertices.length, 38, z],
    ...header,
    ...vertices.flatMap(([x, y, bulge = 0]) => [10, x, 20, y, 42, bulge])
  ]
}

function line(header: Groups): Groups {
  return [
    ...[0, 'LINE', 100, 'AcDbEntity', 8, '0', ...header],
    ...[100, 'AcDbLine', 10, 0, 20, 0, 30, 0, 11, 10, 21, 0, 31, 0]
  ]
}

async function readText(text: string) {
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  const bytes = new TextEncoder().encode(text)
  await db.read(
    bytes.buffer as ArrayBuffer,
    { readOnly: true },
    AcDbFileType.DXF
  )
  return db
}

function blockRecord(name: string): Groups {
  return [
    ...[0, 'BLOCK_RECORD', 100, 'AcDbSymbolTableRecord'],
    ...[100, 'AcDbBlockTableRecord', 2, name]
  ]
}

function readEntities(...entities: Groups[]) {
  const groups: Groups = [
    ...[0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1015'],
    ...[9, '$CECOLOR', 62, 1, 0, 'ENDSEC'],
    ...[0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'BLOCK_RECORD', 70, 2],
    ...blockRecord('*Model_Space'),
    ...blockRecord('*Paper_Space'),
    ...[0, 'ENDTAB', 0, 'ENDSEC'],
    ...[0, 'SECTION', 2, 'ENTITIES', ...entities.flat(), 0, 'ENDSEC'],
    ...[0, 'EOF']
  ]
  return readText(groups.join('\n') + '\n')
}

function modelSpace(db: AcDbDatabase): AcDbEntity[] {
  return [...db.tables.blockTable.modelSpace.newIterator()]
}

function drawnPoints(entity: AcDbEntity): AcGePoint3dLike[] {
  const lines = jest.fn((_points: AcGePoint3dLike[]) => ({}))
  entity.subWorldDraw({ lines } as never)
  return lines.mock.calls[0][0]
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

describe('POLYLINE read from DXF', () => {
  it('mirrors a polyline with extrusion (0,0,-1)', async () => {
    const db = await readEntities(polyline(SHAPE, extrusion([0, 0, -1]), 5))
    const [entity] = modelSpace(db) as AcDb2dPolyline[]

    expect(entity).toBeInstanceOf(AcDb2dPolyline)
    expect(entity.normal).toMatchObject({ x: 0, y: 0, z: -1 })
    expect(entity.elevation).toBe(5)
    expect(entity.getBulgeAt(1)).toBe(1)
    expectSamePoints(entity.subGetGripPoints(), [
      { x: -1, y: 0, z: -5 },
      { x: -3, y: 0, z: -5 },
      { x: -3, y: 2, z: -5 }
    ])
    const { min, max } = entity.geometricExtents
    expectSamePoints(
      [min, max],
      [
        { x: -4, y: 0, z: -5 },
        { x: -1, y: 2, z: -5 }
      ]
    )
  })

  it.each([
    ['+Z', [0, 0, 1]],
    ['-Z', [0, 0, -1]],
    ['tilted', [0.6, 0, 0.8]],
    ['tilted, not normalized', [2, -3, -6]]
  ])('matches LWPOLYLINE for a %s extrusion', async (_name, normal) => {
    const db = await readEntities(
      polyline(SHAPE, extrusion(normal), 5),
      lwpolyline(SHAPE, extrusion(normal), 5)
    )
    const [legacy, lightweight] = modelSpace(db)
    expect(legacy).toBeInstanceOf(AcDb2dPolyline)
    expect(lightweight).toBeInstanceOf(AcDbPolyline)

    expectSamePoints(drawnPoints(legacy), drawnPoints(lightweight))

    const matrix = new AcGeMatrix3d()
      .makeRotationZ(0.5)
      .multiply(new AcGeMatrix3d().makeScale(-2, 2, 2))
    legacy.transformBy(matrix)
    lightweight.transformBy(matrix)
    expectSamePoints(drawnPoints(legacy), drawnPoints(lightweight))
  })

  it.each([
    ['omitted', []],
    ['zero', extrusion([0, 0, 0])]
  ])('uses the Z axis when the extrusion is %s', async (_name, header) => {
    const db = await readEntities(polyline(SHAPE, header))
    const [entity] = modelSpace(db) as AcDb2dPolyline[]
    expect(entity.normal).toMatchObject({ x: 0, y: 0, z: 1 })
  })

  it('applies the extrusion to curve-fit and spline-fit polylines', async () => {
    const splineVertices: Vertex[] = [
      [100, 100, 0, 16],
      [1, 0, 0, 8],
      [3, 0, 0, 8]
    ]
    const db = await readEntities(
      polyline(SHAPE, [70, 2, ...extrusion([0, 0, -1])]),
      polyline(splineVertices, [70, 4, 75, 6, ...extrusion([0, 0, -1])])
    )
    const [fit, spline] = modelSpace(db) as AcDb2dPolyline[]

    expect(fit.polyType).toBe(AcDbPoly2dType.FitCurvePoly)
    expect(fit.subGetGripPoints()[0].x).toBeCloseTo(-1, 8)
    expect(spline.polyType).toBe(AcDbPoly2dType.CubicSplinePoly)
    expect(spline.subGetGripPoints().map(p => p.x)).toEqual([-1, -3])
  })

  it('ignores the extrusion of 3D polylines and meshes', async () => {
    const normal = extrusion([0, 0, -1])
    const corners: Vertex[] = [
      [1, 0],
      [3, 0],
      [1, 2],
      [3, 2]
    ]
    const face: Groups = [
      ...[0, 'VERTEX', 8, '0', 10, 0, 20, 0, 30, 0],
      ...[70, 128, 71, 1, 72, 2, 73, 4, 74, 3]
    ]
    const polyface = polyline(
      corners.map(([x, y]) => [x, y, 0, 192]),
      [70, 64, 71, 4, 72, 1, ...normal]
    )
    polyface.splice(-4, 0, ...face)

    const db = await readEntities(
      polyline(corners, [70, 8, ...normal]),
      polyline(corners, [70, 16, 71, 2, 72, 2, ...normal]),
      polyface
    )
    const entities = modelSpace(db)
    expect(entities[0]).toBeInstanceOf(AcDb3dPolyline)
    expect(entities[1]).toBeInstanceOf(AcDbPolygonMesh)
    expect(entities[2]).toBeInstanceOf(AcDbPolyFaceMesh)
    for (const entity of entities) {
      const { min, max } = entity.geometricExtents
      expect([min.x, max.x]).toEqual([1, 3])
    }
  })

  it.each([
    ['linetype scale', [48, 0.5], { linetypeScale: 0.5 }],
    ['visibility', [60, 1], { visibility: false }],
    ['lineweight', [370, 50], { lineWeight: 50 }]
  ])('reads the %s like LINE does', async (_name, header, expected) => {
    const db = await readEntities(line(header), polyline(SHAPE, header))
    const [reference, entity] = modelSpace(db)
    expect(reference).toMatchObject(expected)
    expect(entity).toMatchObject(expected)
  })

  it('reads the transparency like LINE does', async () => {
    const header = [440, 0x02000000 + 127]
    const db = await readEntities(line(header), polyline(SHAPE, header))
    const [reference, entity] = modelSpace(db)
    expect(reference.transparency.alpha).toBe(127)
    expect(entity.transparency.alpha).toBe(127)
  })

  it('puts a polyline with group 67 into paper space', async () => {
    const db = await readEntities(line([67, 1]), polyline(SHAPE, [67, 1]))
    const paperSpace = db.tables.blockTable.getAt('*Paper_Space')!
    expect(modelSpace(db)).toHaveLength(0)
    expect([...paperSpace.newIterator()].map(e => e.dxfTypeName)).toEqual([
      'LINE',
      'POLYLINE'
    ])
  })

  it('defaults an omitted color to ByLayer, not to $CECOLOR', async () => {
    const db = await readEntities(
      line([]),
      polyline(SHAPE, []),
      polyline(SHAPE, [70, 8]),
      polyline(SHAPE, [62, 3])
    )
    const [reference, entity2d, entity3d, green] = modelSpace(db)
    expect(reference.color.isByLayer).toBe(true)
    expect(entity2d.color.isByLayer).toBe(true)
    expect(entity3d.color.isByLayer).toBe(true)
    expect(green.color.colorIndex).toBe(3)
  })

  it('keeps XData together with the common groups', async () => {
    const db = await readEntities(
      polyline(SHAPE, [370, 50, 1001, 'REPRO', 1000, 'note'])
    )
    const [entity] = modelSpace(db)
    expect(entity.lineWeight).toBe(50)
    expect(entity.getXData('REPRO')).toBeDefined()
    expect(entity.subGetGripPoints()).toHaveLength(3)
  })

  it('keeps the header fields through a DXF round trip', async () => {
    const source = await readEntities(
      polyline(SHAPE, [48, 0.5, 60, 1, 370, 50, ...extrusion([0.6, 0, 0.8])], 5)
    )
    const [before] = modelSpace(source)
    const points = drawnPoints(before)

    const db = await readText(source.dxfOut() as string)
    const [after] = modelSpace(db)
    expect(after).toMatchObject({
      linetypeScale: 0.5,
      visibility: false,
      lineWeight: 50
    })
    expectSamePoints(drawnPoints(after), points)
  })

  it('writes the plot style name type back like LINE', async () => {
    const header = [380, 0]
    const db = await readEntities(line(header), polyline(SHAPE, header))
    const lines = String(db.dxfOut()).split(/\r?\n/)
    const values = (type: string, code: number) => {
      const start = lines.findIndex(
        (text, i) => text.trim() === '0' && lines[i + 1]?.trim() === type
      )
      const found: string[] = []
      for (let i = start + 2; i < lines.length; i += 2) {
        if (lines[i].trim() === '0') break
        if (Number(lines[i]) === code) found.push(lines[i + 1].trim())
      }
      return found
    }
    for (const type of ['LINE', 'POLYLINE']) {
      expect(values(type, 380)).toEqual(['0'])
    }
  })

  it('reads reactors and the extension dictionary like LINE does', async () => {
    const controlStrings = (handle: string): Groups => [
      ...[5, handle, 102, '{ACAD_REACTORS', 330, 'A1', 330, 'A2', 102, '}'],
      ...[102, '{ACAD_XDICTIONARY', 360, 'D1', 102, '}']
    ]
    const reference = line([370, 50])
    reference.splice(2, 0, ...controlStrings('B1'))
    const entity = polyline(SHAPE, [370, 50])
    entity.splice(2, 0, ...controlStrings('B2'))

    const db = await readEntities(reference, entity)
    const entities = modelSpace(db)
    expect(entities.map(e => e.dxfTypeName)).toEqual(['LINE', 'POLYLINE'])
    for (const e of entities) {
      expect(e.getPersistentReactors()).toEqual(['A1', 'A2'])
      expect(e.extensionDictionary).toBe('D1')
      expect(e.lineWeight).toBe(50)
    }
    expect(entities[1].subGetGripPoints()).toHaveLength(3)
  })
})
