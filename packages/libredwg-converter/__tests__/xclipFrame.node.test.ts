/**
 * Node-native ESM integration test (run with `tsx --test`).
 * Jest cannot load libredwg-web's ESM WASM glue via its CJS UMD entry.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  AcDbDatabase,
  acdbHostApplicationServices,
  AcDbDictionary,
  AcDbDictionaryVar
} from '@mlightcad/data-model'

import { AcDbLibreDwgMainThreadConverter } from '../src/AcDbLibreDwgMainThreadConverter.js'

const here = dirname(fileURLToPath(import.meta.url))
const DWG = join(here, 'fixtures', 'assoc-arrays.dwg')

async function readDwg(): Promise<AcDbDatabase> {
  const bytes = readFileSync(DWG)
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  const converter = new AcDbLibreDwgMainThreadConverter({ useWorker: false })
  await converter.read(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    db
  )
  return db
}

test('DWG conversion keeps header XCLIPFRAME and AcDbVariableDictionary', async () => {
  const db = await readDwg()
  const extra = db.dxfHeaderExtras.find(entry => entry.name === '$XCLIPFRAME')
  assert.deepEqual(extra?.pairs, [{ code: 280, value: 2 }])

  const variables = db.objects.dictionary.getAt('AcDbVariableDictionary')
  assert.ok(variables instanceof AcDbDictionary)
  assert.ok(variables.numEntries > 0)

  const cannoscale = variables.getAt('CANNOSCALE')
  assert.ok(cannoscale instanceof AcDbDictionaryVar)
  assert.equal(db.cannoscale, cannoscale.value)
})
