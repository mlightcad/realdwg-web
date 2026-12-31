/**
 * Node-native ESM integration test (run with `tsx --test`).
 * Jest cannot load libredwg-web's ESM WASM glue via its CJS UMD entry.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { Dwg_File_Type } from '@mlightcad/libredwg-web'

import { parseLibreDwgFile } from '../src/AcDbLibreDwgConverterUtil.js'

function asciiDxfToBuffer(dxf: string): ArrayBuffer {
  return new TextEncoder().encode(dxf).buffer
}

function splineDxf(flag70: number): string {
  return `0
SECTION
2
HEADER
9
$ACADVER
1
AC1027
0
ENDSEC
0
SECTION
2
ENTITIES
0
SPLINE
5
AA
100
AcDbEntity
8
0
100
AcDbSpline
70
${flag70}
71
3
72
8
73
4
74
0
40
0
40
0
40
0
40
0
40
1
40
1
40
1
40
1
10
0
20
0
30
0
10
1
20
1
30
0
10
2
20
0
30
0
10
0
20
0
30
0
0
ENDSEC
0
EOF
`
}

function findSpline(database: {
  entities?: Array<{ type: string; flag?: number }>
  tables?: {
    BLOCK_RECORD?: {
      entries?: Array<{ entities?: Array<{ type: string; flag?: number }> }>
    }
  }
}) {
  const fromBlocks =
    database.tables?.BLOCK_RECORD?.entries?.flatMap(
      entry => entry.entities ?? []
    ) ?? []
  return [...(database.entities ?? []), ...fromBlocks].find(
    entity => entity.type === 'SPLINE'
  )
}

test('DXF closed spline keeps group 70 closed bit after LibreDWG parse', async () => {
  const parsed = await parseLibreDwgFile(
    asciiDxfToBuffer(splineDxf(9)),
    Dwg_File_Type.DXF
  )
  const spline = findSpline(parsed.database)
  assert.ok(spline)
  assert.equal((spline.flag ?? 0) & 1, 1)
})

test('DXF open spline does not pick up a closed bit from splineflags', async () => {
  const parsed = await parseLibreDwgFile(
    asciiDxfToBuffer(splineDxf(8)),
    Dwg_File_Type.DXF
  )
  const spline = findSpline(parsed.database)
  assert.ok(spline)
  assert.equal((spline.flag ?? 0) & 1, 0)
})

test('XCLIPFRAME of a DWG is kept, the 0 that a DXF without it gets is not', async () => {
  const bytes = readFileSync(
    new URL('fixtures/assoc-arrays.dwg', import.meta.url)
  )
  const dwg = await parseLibreDwgFile(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  )
  assert.equal(dwg.database.header.XCLIPFRAME, 2)

  const dxf = splineDxf(8)
  for (const [header, expected] of [
    ['', undefined],
    ['9\n$XCLIPFRAME\n280\n0\n', 0],
    ['9\n$XCLIPFRAME\n280\n1\n', 1],
    ['9\n$XCLIPFRAME\n280\n2\n', 2]
  ] as const) {
    const parsed = await parseLibreDwgFile(
      asciiDxfToBuffer(dxf.replace('AC1027\n', `AC1027\n${header}`))
    )
    assert.equal(parsed.database.header.XCLIPFRAME, expected)
  }
})
