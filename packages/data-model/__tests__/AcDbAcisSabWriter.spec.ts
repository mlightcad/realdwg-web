import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  acdbParseAcisSab,
  AcDbAcisSabTag,
  type AcDbAcisSabData
} from '../src/acis/AcDbAcisSab.js'
import { acdbSerializeAcisSab } from '../src/acis/AcDbAcisSabWriter.js'

const sab: AcDbAcisSabData = {
  header: {
    signature: 'ACIS BinaryFile',
    version: 21800,
    numRecords: 0,
    numEntities: 2,
    flags: 12,
    productId: 'test',
    acisVersion: 'ACIS 218.00 NT',
    creationDate: 'test-date',
    unitsInMm: 1,
    resTol: 1e-6,
    norTol: 1e-10
  },
  records: [
    {
      type: 'body',
      tokens: [
        { tag: AcDbAcisSabTag.EntityType, value: 'body' },
        { tag: AcDbAcisSabTag.Pointer, value: -1 },
        { tag: AcDbAcisSabTag.Int, value: -1 },
        { tag: AcDbAcisSabTag.Pointer, value: -1 },
        { tag: AcDbAcisSabTag.Pointer, value: 1 }
      ]
    },
    {
      type: 'transform',
      tokens: [
        { tag: AcDbAcisSabTag.EntityType, value: 'transform' },
        { tag: AcDbAcisSabTag.Pointer, value: -1 },
        { tag: AcDbAcisSabTag.Int, value: -1 },
        {
          tag: AcDbAcisSabTag.LiteralStr,
          value: '1 0 0 0 1 0 0 0 1 1 2 3 1 no_rotate no_reflect no_shear '
        }
      ]
    },
    {
      type: 'plane-surface',
      tokens: [
        { tag: AcDbAcisSabTag.EntityType, value: 'plane-surface' },
        { tag: AcDbAcisSabTag.LocationVec, value: [1, 2, 3] },
        { tag: AcDbAcisSabTag.DirectionVec, value: [0, 0, 1] }
      ]
    },
    {
      type: 'End-of-ACIS-data',
      tokens: [{ tag: AcDbAcisSabTag.EntityType, value: 'End-of-ACIS-data' }]
    }
  ]
}

describe('acdbSerializeAcisSab', () => {
  it('round-trips the binary cube fixture', () => {
    const bytes = new Uint8Array(
      readFileSync(join(__dirname, 'fixtures', 'acis-cube.sab'))
    )
    const parsed = acdbParseAcisSab(bytes)
    const encoded = acdbSerializeAcisSab(parsed)

    expect(acdbParseAcisSab(encoded)).toEqual(parsed)
  })

  it('round-trips supported headers, records, and token values', () => {
    expect(acdbParseAcisSab(acdbSerializeAcisSab(sab))).toEqual(sab)
  })

  it('rejects tags without a decoded SAB representation', () => {
    const invalid: AcDbAcisSabData = {
      ...sab,
      records: [
        {
          type: 'body',
          tokens: [{ tag: AcDbAcisSabTag.Byte, value: 1 }]
        },
        sab.records[sab.records.length - 1]!
      ]
    }

    expect(() => acdbSerializeAcisSab(invalid)).toThrow(
      'cannot serialize unsupported tag'
    )
  })
})
