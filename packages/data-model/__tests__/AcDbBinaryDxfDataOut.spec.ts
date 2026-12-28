import { AcDbDxfFiler } from '../src/base/AcDbDxfFiler'
import { AcDbResultBuffer } from '../src/base/AcDbResultBuffer'
import { AcDbNativeDxfConverter } from '../src/dxf/AcDbNativeDxfConverter'
import { AcDbOle2Frame } from '../src/entity/AcDbOle2Frame'
import { AcDbOleFrame } from '../src/entity/AcDbOleFrame'
import { acdbBytesToHexString } from '../src/misc/proxyGraphic'
import {
  appendEntityToModelSpace,
  setupWorkingDatabase
} from '../test-utils/entityTestUtils'

describe('DXF output of OLE objects and thumbnails', () => {
  it.each([
    ['ascii', 1],
    ['ascii', 127],
    ['ascii', 128],
    ['ascii', 300],
    ['binary', 1],
    ['binary', 127],
    ['binary', 128],
    ['binary', 300]
  ] as const)('preserves %s DXF data with %i bytes', async (format, length) => {
    const db = setupWorkingDatabase()
    const data = Uint8Array.from({ length }, (_, i) => (i * 37 + 10) % 256)
    const ole = new AcDbOleFrame()
    ole.setOleObject(data)
    appendEntityToModelSpace(db, ole)
    const ole2 = new AcDbOle2Frame()
    ole2.setOleObject(data)
    appendEntityToModelSpace(db, ole2)
    db.thumbnailImage = data

    const saved = db.dxfOut('', 16, 'AC1027', {
      format,
      saveThumbnailImage: true
    })
    const bytes =
      typeof saved === 'string' ? new TextEncoder().encode(saved) : saved

    const sections = new Map<string, number[][]>()
    const filer = AcDbDxfFiler.fromBuffer(bytes)
    let current = ''
    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      if (code === 0) {
        current = String(item.value)
        if (current === 'SECTION') current = ''
      } else if (
        code === 2 &&
        current === '' &&
        item.value === 'THUMBNAILIMAGE'
      ) {
        current = 'THUMBNAILIMAGE'
      } else if (
        code === 310 &&
        ['OLEFRAME', 'OLE2FRAME', 'THUMBNAILIMAGE'].includes(current)
      ) {
        const chunks = sections.get(current) ?? []
        chunks.push(Array.from(item.value as Uint8Array))
        sections.set(current, chunks)
      }
    }

    const expected: number[][] = []
    for (let i = 0; i < length; i += 127) {
      expected.push(Array.from(data.subarray(i, i + 127)))
    }
    for (const name of ['OLEFRAME', 'OLE2FRAME', 'THUMBNAILIMAGE']) {
      expect(sections.get(name)).toEqual(expected)
    }
    if (typeof saved === 'string') {
      for (const chunk of expected) {
        expect(saved).toContain(
          `\n${acdbBytesToHexString(Uint8Array.from(chunk))}\n`
        )
      }
    }

    const loaded = setupWorkingDatabase()
    await new AcDbNativeDxfConverter().read(
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer,
      loaded
    )
    const restored = Array.from(
      loaded.tables.blockTable.modelSpace.newIterator()
    ) as AcDbOleFrame[]
    expect(restored.map(e => e.dxfTypeName)).toEqual(['OLEFRAME', 'OLE2FRAME'])
    for (const entity of restored) {
      expect(Array.from(entity.getOleObject() ?? [])).toEqual(Array.from(data))
    }
    expect(Array.from(loaded.thumbnailImage ?? [])).toEqual(Array.from(data))
  })
})

describe('OLE extended data output', () => {
  it.each(['ascii', 'binary'] as const)(
    'preserves empty OLE extended-data strings in %s DXF',
    format => {
      const filer = new AcDbDxfFiler({ outputFormat: format })
      filer.writeResultBuffer(
        new AcDbResultBuffer([
          { code: 1001, value: 'ACAD' },
          { code: 1000, value: 'OLEBEGIN' },
          { code: 1070, value: 3 },
          { code: 1000, value: '' },
          { code: 1000, value: 'OLEEND' }
        ])
      )
      const saved = format === 'binary' ? filer.toBinary() : filer.toString()
      const reader =
        typeof saved === 'string'
          ? AcDbDxfFiler.fromString(saved)
          : AcDbDxfFiler.fromBuffer(saved)
      const strings: unknown[] = []
      while (!reader.atEof) {
        const item = reader.readItem()
        if (!item) break
        if (Number(item.code) === 1000) strings.push(item.value)
      }
      expect(strings).toEqual(['OLEBEGIN', '', 'OLEEND'])
    }
  )
})
