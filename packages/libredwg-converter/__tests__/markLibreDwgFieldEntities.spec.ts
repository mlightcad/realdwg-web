import {
  AcDbAttribute,
  AcDbDatabase,
  acdbHostApplicationServices
} from '@mlightcad/data-model'
import type { DwgDatabase, DwgEntity } from '@mlightcad/libredwg-web'

import { AcDbEntityConverter } from '../src/AcDbEntitiyConverter'
import { acdbMarkLibreDwgFieldEntities } from '../src/markLibreDwgFieldEntities'

type RawEntity = Record<string, unknown> & { hasFields?: boolean }

const attrib = (handle: string, xdict?: string): RawEntity => ({
  type: 'ATTRIB',
  handle,
  layer: 'border',
  ownerBlockRecordSoftId: '752',
  ...(xdict ? { ownerDictionaryHardId: xdict } : {}),
  text: {
    text: 'makeall.dwg',
    styleName: 'STANDARD',
    textHeight: 0.0625,
    startPoint: { x: 0.8125, y: 0.9375, z: 0 },
    rotation: 0,
    obliqueAngle: 0,
    thickness: 0,
    halign: 0,
    valign: 0,
    xScale: 0.8
  },
  tag: 'FILENAME',
  fieldLength: 0,
  flags: 0,
  mtextFlag: 0,
  lockPositionFlag: false,
  isReallyLocked: false
})

/** Mirrors makeall.dwg: INSERT 752 holds field and plain attributes. */
function makeDatabase() {
  const fieldAttrib = attrib('772', '773')
  const plainAttrib = attrib('75E')
  const otherDictAttrib = attrib('790', '791')
  const blockText: RawEntity = { type: 'TEXT', ownerDictionaryHardId: '8A0' }
  const insert: RawEntity = {
    type: 'INSERT',
    handle: '752',
    attribs: [fieldAttrib, plainAttrib, otherDictAttrib]
  }
  const modelSpace = [insert]
  const database = {
    entities: modelSpace,
    objects: {
      DICTIONARY: [
        { handle: '773', entries: { ACAD_FIELD: '8F9' } },
        { handle: '791', entries: { ACAD_XREC_ROUNDTRIP: '900' } },
        { handle: '8A0', entries: { ACAD_FIELD: '8A1' } }
      ]
    },
    tables: {
      BLOCK_RECORD: {
        entries: [
          { name: '*Model_Space', entities: modelSpace },
          { name: 'ANSI A', entities: [blockText] }
        ]
      }
    }
  } as unknown as DwgDatabase
  return { database, fieldAttrib, plainAttrib, otherDictAttrib, blockText }
}

describe('acdbMarkLibreDwgFieldEntities', () => {
  it('flags entities whose extension dictionary holds ACAD_FIELD', () => {
    const { database, fieldAttrib, plainAttrib, otherDictAttrib, blockText } =
      makeDatabase()
    acdbMarkLibreDwgFieldEntities(database)
    expect(fieldAttrib.hasFields).toBe(true)
    expect(blockText.hasFields).toBe(true)
    expect(plainAttrib.hasFields).toBeUndefined()
    expect(otherDictAttrib.hasFields).toBeUndefined()
  })

  it('carries the flag onto the converted attribute', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const { database, fieldAttrib, plainAttrib } = makeDatabase()
    acdbMarkLibreDwgFieldEntities(database)

    const converter = new AcDbEntityConverter()
    const field = converter.convert(
      fieldAttrib as unknown as DwgEntity
    ) as AcDbAttribute
    const plain = converter.convert(
      plainAttrib as unknown as DwgEntity
    ) as AcDbAttribute

    expect(field).toBeInstanceOf(AcDbAttribute)
    expect(field.extensionDictionary).toBe('773')
    expect(field.hasFields).toBe(true)
    expect(plain.hasFields).toBe(false)
  })
})
