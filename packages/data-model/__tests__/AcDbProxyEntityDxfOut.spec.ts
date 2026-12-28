import { AcDbDxfFiler } from '../src/base/AcDbDxfFiler'
import { AcDbNativeDxfConverter } from '../src/dxf/AcDbNativeDxfConverter'
import { AcDbProxyEntity } from '../src/entity/AcDbProxyEntity'
import { acdbBytesToHexString } from '../src/misc/proxyGraphic'
import {
  appendEntityToModelSpace,
  setupWorkingDatabase
} from '../test-utils/entityTestUtils'

describe('AcDbProxyEntity DXF output', () => {
  it.each([
    ['ascii', 1],
    ['ascii', 127],
    ['ascii', 128],
    ['ascii', 300],
    ['binary', 1],
    ['binary', 127],
    ['binary', 128],
    ['binary', 300]
  ] as const)(
    'round-trips %s DXF with %i proxy graphic bytes',
    async (format, length) => {
      const db = setupWorkingDatabase()
      const data = Uint8Array.from({ length }, (_, i) => (i * 37 + 10) % 256)
      const entity = new AcDbProxyEntity()
      entity.setProxyGraphic(data)
      appendEntityToModelSpace(db, entity)

      const saved = db.dxfOut('', 16, 'AC1027', { format })
      const bytes =
        typeof saved === 'string' ? new TextEncoder().encode(saved) : saved

      const filer = AcDbDxfFiler.fromBuffer(bytes)
      let inProxy = false
      const chunks: Array<string | Uint8Array> = []
      let declaredLength: number | undefined
      while (!filer.atEof) {
        const item = filer.readItem()
        if (!item) break
        const code = Number(item.code)
        if (code === 0) {
          inProxy = item.value === 'ACAD_PROXY_ENTITY'
        } else if (inProxy && code === 160) {
          declaredLength = Number(item.value)
        } else if (inProxy && code === 310) {
          chunks.push(item.value as string | Uint8Array)
        }
      }

      expect(declaredLength).toBe(length)
      expect(chunks).toHaveLength(Math.ceil(length / 127))
      chunks.forEach((chunk, i) => {
        const expected = data.subarray(i * 127, (i + 1) * 127)
        expect(chunk).toBeInstanceOf(Uint8Array)
        expect(Array.from(chunk as Uint8Array)).toEqual(Array.from(expected))
        if (typeof saved === 'string') {
          expect(saved).toContain(`\n${acdbBytesToHexString(expected)}\n`)
        }
      })

      const loaded = setupWorkingDatabase()
      await new AcDbNativeDxfConverter().read(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ) as ArrayBuffer,
        loaded
      )
      const [restored] = loaded.tables.blockTable.modelSpace.newIterator()
      expect(restored).toBeInstanceOf(AcDbProxyEntity)
      expect(
        Array.from((restored as AcDbProxyEntity).proxyGraphic ?? [])
      ).toEqual(Array.from(data))
    }
  )

  it('omits proxy graphics when the entity has none', () => {
    const db = setupWorkingDatabase()
    const entity = new AcDbProxyEntity()
    appendEntityToModelSpace(db, entity)
    const filer = new AcDbDxfFiler({ database: db, outputFormat: 'binary' })
    entity.dxfOutFields(filer)
    const reader = AcDbDxfFiler.fromBuffer(filer.toBinary())
    const codes: number[] = []
    while (!reader.atEof) {
      const item = reader.readItem()
      if (!item) break
      codes.push(Number(item.code))
    }
    expect(codes).not.toContain(160)
    expect(codes).not.toContain(310)
  })
})

describe('AcDbProxyEntity AutoCAD DXF layouts', () => {
  const versions = [
    ['AC1014', false],
    ['AC1015', false],
    ['AC1018', false],
    ['AC1021', false],
    ['AC1024', true],
    ['AC1027', true],
    ['AC1032', true]
  ] as const
  const cases = versions.flatMap(([version, modern]) =>
    (['ascii', 'binary'] as const).map(
      format => [version, format, modern] as const
    )
  )

  function toBuffer(saved: string | Uint8Array): ArrayBuffer {
    const bytes =
      typeof saved === 'string' ? new TextEncoder().encode(saved) : saved
    return bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer
  }

  function proxyFields(saved: string | Uint8Array): Array<[number, unknown]> {
    const filer = AcDbDxfFiler.fromBuffer(toBuffer(saved))
    const result: Array<[number, unknown]> = []
    let active = false
    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      if (code === 0 || code === 1001) {
        active = false
      } else if (code === 100 && item.value === 'AcDbProxyEntity') {
        active = true
      } else if (active) {
        result.push([
          code,
          item.value instanceof Uint8Array ? Array.from(item.value) : item.value
        ])
      }
    }
    return result
  }

  it.each(cases)(
    'writes %s %s proxy graphics with the version-specific length code',
    async (version, format, modern) => {
      const db = setupWorkingDatabase()
      const entity = new AcDbProxyEntity()
      const graphic = Uint8Array.from([0, 10, 13, 32, 127, 128, 255])
      entity.setProxyGraphic(graphic)
      entity.objectDrawingFormat = 0x006a001f
      appendEntityToModelSpace(db, entity)

      const saved = db.dxfOut('', 16, version, { format })
      const fields = proxyFields(saved)
      expect(fields).toContainEqual([modern ? 160 : 92, graphic.length])
      expect(fields.some(([code]) => code === (modern ? 92 : 160))).toBe(false)
      if (version === 'AC1032') {
        expect(fields).toContainEqual([71, 0x1f])
        expect(fields).toContainEqual([97, 0x6a])
        expect(fields.some(([code]) => code === 95)).toBe(false)
      } else {
        expect(fields).toContainEqual([95, 0x006a001f])
      }

      if (typeof saved !== 'string') {
        // Binary DXF: 16-bit group code, one-byte length, raw bytes.
        const encoded = Buffer.concat([
          Buffer.from([0x36, 0x01, graphic.length]),
          Buffer.from(graphic)
        ])
        expect(Buffer.from(saved).includes(encoded)).toBe(true)
      }

      const loaded = setupWorkingDatabase()
      await new AcDbNativeDxfConverter().read(toBuffer(saved), loaded)
      const [restored] = loaded.tables.blockTable.modelSpace.newIterator()
      expect((restored as AcDbProxyEntity).objectDrawingFormat).toBe(0x006a001f)
      expect(Array.from((restored as AcDbProxyEntity).proxyGraphic!)).toEqual(
        Array.from(graphic)
      )
    }
  )

  it.each(cases)(
    'separates and preserves AutoCAD proxy data when saving %s %s',
    async (version, format, modern) => {
      for (const withGraphics of [true, false]) {
        const source = setupWorkingDatabase()
        appendEntityToModelSpace(source, new AcDbProxyEntity())
        const base = source.dxfOut('', 16, 'AC1015') as string
        const marker = '100\nAcDbProxyEntity\n'
        const start = base.indexOf(marker) + marker.length
        const end = base.indexOf('0\n', start)
        expect(start).toBeGreaterThanOrEqual(marker.length)

        const legacy = [
          ...(withGraphics ? ['92', '3', '310', '0102FF'] : []),
          '93',
          '16',
          '310',
          'A1B2',
          '340',
          '0',
          '94',
          '0'
        ]
        const input =
          base.slice(0, start) +
          ['90', '498', '91', '500', ...legacy, ''].join('\n') +
          base.slice(end)

        const db = setupWorkingDatabase()
        await new AcDbNativeDxfConverter().read(toBuffer(input), db)
        const [entity] = db.tables.blockTable.modelSpace.newIterator()
        expect(entity).toBeInstanceOf(AcDbProxyEntity)
        expect(
          Array.from((entity as AcDbProxyEntity).proxyGraphic ?? [])
        ).toEqual(withGraphics ? [1, 2, 255] : [])

        const saved = db.dxfOut('', 16, version, { format })
        const fields = proxyFields(saved)
        const tail = fields.slice(
          fields.findIndex(([code]) => code === (modern ? 161 : 93))
        )
        expect(tail).toEqual([
          [modern ? 161 : 93, 16],
          [310, [0xa1, 0xb2]],
          [340, '0'],
          [94, 0]
        ])
      }
    }
  )
})
