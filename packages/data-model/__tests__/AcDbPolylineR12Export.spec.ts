import { AcGePoint2d, AcGePoint3dLike } from '@mlightcad/geometry-engine'

import { acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database'
import { AcDb2dPolyline, AcDbEntity, AcDbPolyline } from '../src/entity'

type Vertex = [number, number, number?, number?, number?]

function createDatabase(...polylines: AcDbPolyline[]) {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  polylines.forEach(polyline =>
    db.tables.blockTable.modelSpace.appendEntity(polyline)
  )
  return db
}

/** Vertices are x, y, bulge, start width and end width. */
function lwpolyline(vertices: Vertex[]) {
  const polyline = new AcDbPolyline()
  vertices.forEach(([x, y, bulge = 0, startWidth = -1, endWidth = -1], i) =>
    polyline.addVertexAt(i, new AcGePoint2d(x, y), bulge, startWidth, endWidth)
  )
  return polyline
}

async function readDatabase(dxf: string) {
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  await db.read(new TextEncoder().encode(dxf).buffer as never, {
    readOnly: true
  })
  return db
}

/** Group code / value pairs of each entity in the ENTITIES section. */
function entityGroups(dxf: string) {
  const lines = dxf.split(/\r?\n/).map(line => line.trim())
  const start = lines.findIndex(
    (line, i) => line === 'ENTITIES' && lines[i - 1] === '2'
  )
  const entities: Array<{ type: string; groups: Array<[number, string]> }> = []
  for (let i = start + 1; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i])
    const value = lines[i + 1]
    if (code === 0) {
      if (value === 'ENDSEC') break
      entities.push({ type: value, groups: [] })
    } else {
      entities[entities.length - 1]?.groups.push([code, value])
    }
  }
  return entities
}

function values(groups: Array<[number, string]>, code: number) {
  return groups.filter(([c]) => c === code).map(([, value]) => Number(value))
}

function drawnPoints(entity: AcDbEntity): AcGePoint3dLike[] {
  const lines = jest.fn((_points: AcGePoint3dLike[]) => ({}))
  entity.subWorldDraw({ lines } as never)
  return lines.mock.calls[0][0]
}

describe('LWPOLYLINE saved as R12 POLYLINE', () => {
  it('keeps the normal, elevation and thickness', async () => {
    const source = lwpolyline([
      [1, 0],
      [3, 0, 1],
      [3, 2]
    ])
    source.normal = { x: 0.6, y: 0, z: -0.8 }
    source.elevation = 5
    source.thickness = 2
    const points = drawnPoints(source)
    const dxf = createDatabase(source).dxfOut(undefined, 16, 'AC1009') as string

    const [polyline] = entityGroups(dxf)
    expect(polyline.type).toBe('POLYLINE')
    expect(values(polyline.groups, 39)).toEqual([2])
    expect(values(polyline.groups, 210)).toEqual([0.6])
    expect(values(polyline.groups, 230)).toEqual([-0.8])

    const db = await readDatabase(dxf)
    const [entity] = [...db.tables.blockTable.modelSpace.newIterator()]
    expect(entity).toBeInstanceOf(AcDb2dPolyline)
    const read = entity as AcDb2dPolyline
    expect(read.normal.x).toBeCloseTo(0.6, 12)
    expect(read.normal.z).toBeCloseTo(-0.8, 12)
    expect(read.elevation).toBe(5)
    const after = drawnPoints(read)
    expect(after).toHaveLength(points.length)
    after.forEach((point, i) => {
      expect(point.x).toBeCloseTo(points[i].x, 8)
      expect(point.y).toBeCloseTo(points[i].y, 8)
      expect(point.z).toBeCloseTo(points[i].z, 8)
    })
  })

  it('writes a constant width on the POLYLINE and other widths per VERTEX', () => {
    const constant = lwpolyline([
      [0, 0, 0, 0.5, 0.5],
      [10, 0, 0, 0.5, 0.5]
    ])
    const tapered = lwpolyline([
      [0, 5, 0, 1, 2],
      [10, 5],
      [20, 5, 0, 3, 0]
    ])
    const dxf = createDatabase(constant, tapered).dxfOut(
      undefined,
      16,
      'AC1009'
    ) as string

    const entities = entityGroups(dxf)
    const polylines = entities.filter(entity => entity.type === 'POLYLINE')
    const vertices = entities.filter(entity => entity.type === 'VERTEX')
    expect(polylines).toHaveLength(2)
    expect(vertices).toHaveLength(5)

    expect(values(polylines[0].groups, 40)).toEqual([0.5])
    expect(values(polylines[0].groups, 41)).toEqual([0.5])
    expect(values(vertices[0].groups, 40)).toEqual([])
    expect(values(vertices[1].groups, 41)).toEqual([])

    expect(values(polylines[1].groups, 40)).toEqual([])
    expect(vertices.slice(2).map(v => values(v.groups, 40))).toEqual([
      [1],
      [],
      [3]
    ])
    expect(vertices.slice(2).map(v => values(v.groups, 41))).toEqual([
      [2],
      [],
      []
    ])
  })
})
