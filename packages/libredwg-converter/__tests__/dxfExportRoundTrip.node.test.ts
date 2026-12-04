/**
 * Node-native ESM integration test (run with `tsx --test`).
 * Jest cannot load libredwg-web's ESM WASM glue via its CJS UMD entry.
 *
 * Covers: data-model dxfOut → LibreDWG WASM DXF read (#294).
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import {
  AcDb3dSolid,
  AcDbDatabase,
  acdbHostApplicationServices,
  AcDbLine,
  AcDbPolyFaceMesh,
  AcDbRegion,
  AcGePoint3d,
  AcGiLineWeight
} from '@mlightcad/data-model'
import {
  Dwg_File_Type,
  Dwg_Object_Type,
  LibreDwg
} from '@mlightcad/libredwg-web'

import {
  detectLibreDwgFileType,
  parseDxf
} from '../src/AcDbLibreDwgConverterUtil.js'
import { AcDbLibreDwgMainThreadConverter } from '../src/AcDbLibreDwgMainThreadConverter.js'

function asciiDxfToBuffer(dxf: string): ArrayBuffer {
  return new TextEncoder().encode(dxf).buffer
}

/** Collect each VPORT table-record body from the TABLES section. */
function vportTableRecordBodies(dxf: string): string[] {
  const tablesStart = dxf.indexOf('0\nSECTION\n2\nTABLES\n')
  assert.ok(tablesStart >= 0)
  const tablesEnd = dxf.indexOf('\n0\nENDSEC\n', tablesStart)
  const tables = dxf.slice(tablesStart, tablesEnd)
  const bodies: string[] = []
  let searchFrom = 0
  while (true) {
    const start = tables.indexOf('0\nVPORT\n', searchFrom)
    if (start < 0) break
    let j = start + '0\nVPORT\n'.length
    let end = tables.length
    while (true) {
      const p = tables.indexOf('\n0\n', j)
      if (p < 0) break
      const type = tables.slice(p + 3).split('\n')[0]
      if (/^[A-Z_*]/.test(type)) {
        end = p
        break
      }
      j = p + 3
    }
    bodies.push(tables.slice(start, end))
    searchFrom = end
  }
  return bodies
}

test('detectLibreDwgFileType distinguishes ASCII DXF from DWG', () => {
  assert.equal(
    detectLibreDwgFileType('0\nSECTION\n2\nHEADER\n'),
    Dwg_File_Type.DXF
  )
  assert.equal(
    detectLibreDwgFileType(asciiDxfToBuffer('999\ncomment\n')),
    Dwg_File_Type.DXF
  )
  assert.equal(
    detectLibreDwgFileType(new TextEncoder().encode('AC1015').buffer),
    Dwg_File_Type.DWG
  )
})

test('default AC1015 dxfOut is readable by LibreDWG (no invalid VPORT group 45)', async () => {
  const source = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = source
  source.createDefaultData()

  const line = new AcDbLine(
    new AcGePoint3d(0, 0, 0),
    new AcGePoint3d(10, 20, 0)
  )
  line.layer = '0'
  source.tables.blockTable.modelSpace.appendEntity(line)

  const dxf = source.dxfOut(undefined, 6, 'AC1015') as string
  assert.equal(typeof dxf, 'string')

  for (const body of vportTableRecordBodies(dxf)) {
    assert.equal(
      /\n45\n/.test(body),
      false,
      'VPORT table record must not emit DXF group 45'
    )
    assert.equal(
      /\n292\n/.test(body),
      false,
      'AC1015 VPORT must not emit R2007+ lighting group 292'
    )
    assert.match(body, /\n40\n/)
  }

  const parsed = await parseDxf(dxf)
  assert.ok(parsed.database.tables.VPORT.entries.length > 0)
  assert.ok(
    parsed.database.tables.VPORT.entries.some(e => /^\*ACTIVE$/i.test(e.name))
  )
  assert.ok(parsed.database.entities.length >= 1)

  const target = new AcDbDatabase()
  const converter = new AcDbLibreDwgMainThreadConverter({ useWorker: false })
  await converter.read(asciiDxfToBuffer(dxf), target)

  const entities = [...target.tables.blockTable.modelSpace.newIterator()]
  assert.ok(entities.some(e => e instanceof AcDbLine))

  const active = target.tables.viewportTable.getAt('*Active')
  assert.ok(active)
  assert.ok(active.viewHeight > 0)
})

test('SAT solid and REGION DXF output is readable by LibreDWG', async () => {
  const sat = [
    '400 2 1 0',
    '16 Autodesk AutoCAD ACIS',
    '1 1e-6 1e-10',
    'body $-1 #',
    `point $-1 1 2 3 # ${'A'.repeat(260)}`
  ].join('\n')
  const source = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = source
  source.createDefaultData()
  source.tables.blockTable.modelSpace.appendEntity([
    new AcDb3dSolid(sat, 1),
    new AcDbRegion(sat, 1)
  ])
  const dxf = source.dxfOut(undefined, 6, 'AC1015')
  assert.equal(typeof dxf, 'string')
  const libredwg = await LibreDwg.create()
  const drawing = libredwg.dwg_read_data(dxf, Dwg_File_Type.DXF)
  assert.ok(drawing)
  try {
    for (const type of [
      Dwg_Object_Type.DWG_TYPE_3DSOLID,
      Dwg_Object_Type.DWG_TYPE_REGION
    ]) {
      const entities = libredwg.dwg_getall_entity_by_type(drawing, type)
      assert.equal(entities.length, 1)
      const pointer = libredwg.dwg_dynapi_entity_data<number>(
        entities[0]!,
        'acis_data'
      )
      assert.ok(pointer)
      const data = libredwg.UTF8ToString(pointer)
      assert.match(data, /point \$-1 1 2 3/)
      assert.ok(data.includes('A'.repeat(260)))
    }
  } finally {
    libredwg.dwg_free(drawing)
  }
})

test('R2000+ keeps no-plot layers even when every layer is no-plot', async () => {
  const source = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = source
  source.createDefaultData()
  for (const layer of source.tables.layerTable.newIterator()) {
    layer.isPlottable = false
  }

  const dxf = source.dxfOut(undefined, 6, 'AC1015') as string

  const parsed = await parseDxf(dxf)
  assert.equal(parsed.database.header.ACADVER, 'AC1015')

  const target = new AcDbDatabase()
  const converter = new AcDbLibreDwgMainThreadConverter({ useWorker: false })
  await converter.read(asciiDxfToBuffer(dxf), target)

  const layer0 = target.tables.layerTable.getAt('0')
  assert.ok(layer0)
  assert.equal(layer0.isPlottable, false)
})

test('DXF entity and layer lineweights survive LibreDWG indexes', async () => {
  const source = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = source
  source.createDefaultData()
  const weights = [
    AcGiLineWeight.LineWeight030,
    AcGiLineWeight.ByBlock,
    AcGiLineWeight.ByLineWeightDefault,
    AcGiLineWeight.ByLayer,
    AcGiLineWeight.LineWeight000,
    AcGiLineWeight.LineWeight211
  ]
  weights.forEach((weight, i) => {
    const line = new AcDbLine(
      new AcGePoint3d(0, i, 0),
      new AcGePoint3d(10, i, 0)
    )
    line.layer = '0'
    line.lineWeight = weight
    source.tables.blockTable.modelSpace.appendEntity(line)
  })
  source.tables.layerTable.getAt('0')!.lineWeight = AcGiLineWeight.LineWeight050

  const dxf = source.dxfOut(undefined, 6, 'AC1015') as string
  const parsed = await parseDxf(dxf)

  const byY = new Map(
    parsed.database.entities.map(e => [
      Math.round((e as unknown as { startPoint: { y: number } }).startPoint.y),
      e.lineweight
    ])
  )
  weights.forEach((weight, i) => assert.equal(byY.get(i), weight))
  const layer0 = parsed.database.tables.LAYER.entries.find(l => l.name === '0')
  assert.equal(layer0?.lineweight, AcGiLineWeight.LineWeight050)
})

// The reader only understands POLYLINE_PFACE once libredwg-web ships
// dwg_entity_polyline_pface_get_mesh; older releases drop the whole mesh.
async function parserReadsPolyfaces() {
  const libredwg = await LibreDwg.create()
  return (
    typeof (libredwg as unknown as Record<string, unknown>)
      .dwg_entity_polyline_pface_get_mesh === 'function'
  )
}

test('polyface mesh faces survive dxfOut and the LibreDWG DXF reader', async t => {
  if (!(await parserReadsPolyfaces())) {
    t.skip('installed libredwg-web cannot read polyface meshes yet')
    return
  }
  const source = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = source
  source.createDefaultData()
  source.tables.blockTable.modelSpace.appendEntity(
    new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 10, y: 0, z: 0 },
        { x: 10, y: 10, z: 0 },
        { x: 0, y: 10, z: 0 },
        { x: 5, y: 5, z: 8 }
      ],
      // A triangle, a face with a hidden edge, and a quad
      [
        [1, 2, 5],
        [2, -3, 5],
        [1, 4, 3, 2]
      ]
    )
  )

  const dxf = source.dxfOut(undefined, 6, 'AC1015') as string
  const parsed = await parseDxf(dxf)
  const mesh = parsed.database.entities.find(
    e => e.type === 'POLYLINE2D' && (e.flag & 64) !== 0
  ) as { vertices: Record<string, number>[] } | undefined
  assert.ok(mesh, 'polyface mesh must be read back as a polyface')

  const points = mesh.vertices.filter(v => (v.flag! & 64) !== 0)
  const faces = mesh.vertices.filter(v => (v.flag! & 64) === 0)
  assert.deepEqual(
    points.map(v => [v.x, v.y, v.z]),
    [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
      [5, 5, 8]
    ]
  )
  assert.deepEqual(
    faces.map(v => [
      v.polyfaceIndex0,
      v.polyfaceIndex1,
      v.polyfaceIndex2,
      v.polyfaceIndex3 ?? 0
    ]),
    [
      [1, 2, 5, 0],
      [2, -3, 5, 0],
      [1, 4, 3, 2]
    ]
  )
})
