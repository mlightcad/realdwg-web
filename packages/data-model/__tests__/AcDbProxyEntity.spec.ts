import { AcGeMatrix3d, AcGePoint3d } from '@mlightcad/geometry-engine'
import type { AcGiMTextData, AcGiTextStyle } from '@mlightcad/graphic-interface'

import { AcDbDatabase, AcDbLayerTableRecord } from '../src'
import { AcDbProxyEntity } from '../src/entity/AcDbProxyEntity'
import {
  AcDbProxyGraphic,
  AcDbProxyGraphicType,
  acdbLoadProxyGraphicFromDxf
} from '../src/misc/proxyGraphic'
import { setupWorkingDatabase } from '../test-utils/entityTestUtils'

function writeUint32LE(buffer: Uint8Array, offset: number, value: number) {
  const view = new DataView(buffer.buffer, buffer.byteOffset + offset, 4)
  view.setUint32(0, value, true)
}

function writeDoubleLE(buffer: Uint8Array, offset: number, value: number) {
  const view = new DataView(buffer.buffer, buffer.byteOffset + offset, 8)
  view.setFloat64(0, value, true)
}

function buildPolylineProxyGraphic(
  points: Array<[number, number, number]>
): Uint8Array {
  const dataSize = 4 + points.length * 24
  const chunkSize = 8 + dataSize
  const buffer = new Uint8Array(8 + chunkSize)
  writeUint32LE(buffer, 8, chunkSize)
  writeUint32LE(buffer, 12, AcDbProxyGraphicType.Polyline)
  writeUint32LE(buffer, 16, points.length)
  let offset = 20
  for (const [x, y, z] of points) {
    writeDoubleLE(buffer, offset, x)
    writeDoubleLE(buffer, offset + 8, y)
    writeDoubleLE(buffer, offset + 16, z)
    offset += 24
  }
  return buffer
}

function buildExtentsProxyGraphic(
  min: [number, number, number],
  max: [number, number, number]
): Uint8Array {
  const chunkSize = 8 + 48
  const buffer = new Uint8Array(8 + chunkSize)
  writeUint32LE(buffer, 8, chunkSize)
  writeUint32LE(buffer, 12, AcDbProxyGraphicType.Extents)
  writeDoubleLE(buffer, 16, min[0])
  writeDoubleLE(buffer, 24, min[1])
  writeDoubleLE(buffer, 32, min[2])
  writeDoubleLE(buffer, 40, max[0])
  writeDoubleLE(buffer, 48, max[1])
  writeDoubleLE(buffer, 56, max[2])
  return buffer
}

describe('AcDbProxyGraphic', () => {
  it('renders polyline commands through the renderer', () => {
    const graphic = buildPolylineProxyGraphic([
      [0, 0, 0],
      [10, 0, 0]
    ])
    const parser = new AcDbProxyGraphic(graphic)
    const linesResult = { id: 'lines' }
    const groupResult = { id: 'group' }
    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      lines: jest.fn(() => linesResult),
      group: jest.fn(() => groupResult)
    }

    const result = parser.worldDraw(renderer as never)
    expect(result).toBe(groupResult)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    const points = (renderer.lines as jest.Mock).mock
      .calls[0][0] as AcGePoint3d[]
    expect(points).toHaveLength(2)
    expect(points[0]).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(points[1]).toMatchObject({ x: 10, y: 0, z: 0 })
  })

  it('scans extents without rendering', () => {
    const graphic = buildExtentsProxyGraphic([1, 2, 3], [4, 5, 6])
    const parser = new AcDbProxyGraphic(graphic)
    const extents = parser.scanExtents()
    expect(extents?.[0]).toMatchObject({ x: 1, y: 2, z: 3 })
    expect(extents?.[1]).toMatchObject({ x: 4, y: 5, z: 6 })
  })

  it('loads proxy graphic bytes from DXF hex chunks', () => {
    const graphic = buildPolylineProxyGraphic([[0, 0, 0]])
    const hex = Array.from(graphic, byte =>
      byte.toString(16).padStart(2, '0')
    ).join('')
    const loaded = acdbLoadProxyGraphicFromDxf(graphic.length, [hex])
    expect(loaded).toEqual(graphic)
  })

  it('persists AttributeFill across polygons until FillNever (2) and restores renderer traits', () => {
    function buildChunk(type: number, payload: Uint8Array): Uint8Array {
      const out = new Uint8Array(8 + payload.length)
      writeUint32LE(out, 0, out.length)
      writeUint32LE(out, 4, type)
      out.set(payload, 8)
      return out
    }
    function buildFillChunk(mode: number): Uint8Array {
      const payload = new Uint8Array(4)
      writeUint32LE(payload, 0, mode)
      return buildChunk(AcDbProxyGraphicType.AttributeFill, payload)
    }
    function buildPolygonChunk(
      pts: Array<[number, number, number]>
    ): Uint8Array {
      const payload = new Uint8Array(4 + pts.length * 24)
      writeUint32LE(payload, 0, pts.length)
      pts.forEach(([x, y, z], idx) => {
        writeDoubleLE(payload, 4 + idx * 24, x)
        writeDoubleLE(payload, 12 + idx * 24, y)
        writeDoubleLE(payload, 20 + idx * 24, z)
      })
      return buildChunk(AcDbProxyGraphicType.Polygon, payload)
    }

    const tri: Array<[number, number, number]> = [
      [0, 0, 0],
      [4, 0, 0],
      [0, 3, 0]
    ]
    const chunks = [
      buildFillChunk(1), // FillAlways
      buildPolygonChunk(tri),
      buildPolygonChunk(tri), // still filled!
      buildFillChunk(2), // FillNever
      buildPolygonChunk(tri) // unfilled outline
    ]
    const totalLen = 8 + chunks.reduce((acc, c) => acc + c.length, 0)
    const stream = new Uint8Array(totalLen)
    let pos = 8
    for (const c of chunks) {
      stream.set(c, pos)
      pos += c.length
    }

    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({ tag: 'orig-color' }) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0,
        drawOrder: 7,
        fillType: { solidFill: false, patternAngle: 0, definitionLines: [] }
      },
      area: jest.fn(() => ({ id: 'area' })),
      lines: jest.fn(() => ({ id: 'lines' })),
      group: jest.fn(() => ({ id: 'group' }))
    }

    new AcDbProxyGraphic(stream).worldDraw(renderer as never)
    expect(renderer.area).toHaveBeenCalledTimes(2)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    expect(renderer.subEntityTraits.drawOrder).toBe(7)
    expect(renderer.subEntityTraits.fillType.solidFill).toBe(false)
  })

  it('restarts from the default layer after the scanExtents fallback pass', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    db.tables.layerTable.add(new AcDbLayerTableRecord({ name: 'HEAVY' }))
    const layerIndex = db.tables.layerTable
      .newIterator()
      .toArray()
      .findIndex(layer => layer.name === 'HEAVY')

    const polyline = buildPolylineProxyGraphic([
      [0, 0, 0],
      [10, 0, 0]
    ]).subarray(8)
    const layerChunk = new Uint8Array(12)
    writeUint32LE(layerChunk, 0, layerChunk.length)
    writeUint32LE(layerChunk, 4, AcDbProxyGraphicType.AttributeLayer)
    writeUint32LE(layerChunk, 8, layerIndex)
    const stream = new Uint8Array(8 + polyline.length * 2 + layerChunk.length)
    stream.set(polyline, 8)
    stream.set(layerChunk, 8 + polyline.length)
    stream.set(polyline, 8 + polyline.length + layerChunk.length)

    const parser = new AcDbProxyGraphic(stream, {
      database: db,
      defaultLayer: 'BASE'
    })
    expect(parser.scanExtents()).toBeDefined()

    const drawnLayers: string[] = []
    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      lines: jest.fn(() => {
        drawnLayers.push(renderer.subEntityTraits.layer)
        return { id: 'lines' }
      }),
      group: jest.fn(() => ({ id: 'group' }))
    }
    parser.worldDraw(renderer as never)
    expect(drawnLayers).toEqual(['BASE', 'HEAVY'])
  })

  it('composes nested PushMatrix transforms and scales Circle radius', () => {
    function buildPushMatrix(mRowMajor: number[]): Uint8Array {
      const out = new Uint8Array(8 + 128)
      writeUint32LE(out, 0, out.length)
      writeUint32LE(out, 4, AcDbProxyGraphicType.PushMatrix)
      mRowMajor.forEach((v, idx) => writeDoubleLE(out, 8 + idx * 8, v))
      return out
    }
    const pushTranslate = buildPushMatrix([
      1, 0, 0, 10, 0, 1, 0, 20, 0, 0, 1, 0, 0, 0, 0, 1
    ])
    const pushScale2 = buildPushMatrix([
      2, 0, 0, 3, 0, 2, 0, 4, 0, 0, 2, 0, 0, 0, 0, 1
    ])
    const circleChunk = new Uint8Array(8 + 56)
    writeUint32LE(circleChunk, 0, circleChunk.length)
    writeUint32LE(circleChunk, 4, AcDbProxyGraphicType.Circle)
    writeDoubleLE(circleChunk, 8, 1) // cx
    writeDoubleLE(circleChunk, 16, 2) // cy
    writeDoubleLE(circleChunk, 24, 0) // cz
    writeDoubleLE(circleChunk, 32, 5) // radius
    writeDoubleLE(circleChunk, 40, 0) // nx
    writeDoubleLE(circleChunk, 48, 0) // ny
    writeDoubleLE(circleChunk, 56, 1) // nz

    const popChunk = new Uint8Array(8)
    writeUint32LE(popChunk, 0, 8)
    writeUint32LE(popChunk, 4, AcDbProxyGraphicType.PopMatrix)

    const chunks = [pushTranslate, pushScale2, circleChunk, popChunk, popChunk]
    const stream = new Uint8Array(
      8 + chunks.reduce((acc, c) => acc + c.length, 0)
    )
    let pos = 8
    for (const c of chunks) {
      stream.set(c, pos)
      pos += c.length
    }

    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      circularArc: jest.fn(() => ({ id: 'arc' })),
      group: jest.fn(() => ({ id: 'group' }))
    }

    new AcDbProxyGraphic(stream).worldDraw(renderer as never)
    expect(renderer.circularArc).toHaveBeenCalledTimes(1)
    const arc = (renderer.circularArc as jest.Mock).mock.calls[0][0]
    // Composed: translate(10, 20) * (scale(2) + translate(3, 4)) applied to (1, 2) -> (10 + 3 + 2*1, 20 + 4 + 2*2) = (15, 28)
    expect(arc.center.x).toBeCloseTo(15, 6)
    expect(arc.center.y).toBeCloseTo(28, 6)
    expect(arc.radius).toBeCloseTo(10, 6)
  })

  it('draws clockwise CircularArc3P through the mid-point instead of complementing to 270 deg', () => {
    const chunk = new Uint8Array(8 + 72)
    writeUint32LE(chunk, 0, chunk.length)
    writeUint32LE(chunk, 4, AcDbProxyGraphicType.CircularArc3P)
    // Clockwise quarter circle from (0, 10, 0) -> (7.0710678, 7.0710678, 0) -> (10, 0, 0)
    const s = Math.SQRT1_2 * 10
    writeDoubleLE(chunk, 8, 0)
    writeDoubleLE(chunk, 16, 10)
    writeDoubleLE(chunk, 24, 0)
    writeDoubleLE(chunk, 32, s)
    writeDoubleLE(chunk, 40, s)
    writeDoubleLE(chunk, 48, 0)
    writeDoubleLE(chunk, 56, 10)
    writeDoubleLE(chunk, 64, 0)
    writeDoubleLE(chunk, 72, 0)

    const stream = new Uint8Array(8 + chunk.length)
    stream.set(chunk, 8)

    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      circularArc: jest.fn(() => ({ id: 'arc' })),
      group: jest.fn(() => ({ id: 'group' }))
    }

    new AcDbProxyGraphic(stream).worldDraw(renderer as never)
    const arc = (renderer.circularArc as jest.Mock).mock.calls[0][0]
    expect(arc.radius).toBeCloseTo(10, 5)
    expect(arc.endAngle - arc.startAngle).toBeCloseTo(Math.PI / 2, 5)
    expect(arc.normal.z).toBeCloseTo(-1, 5)
    const mid = arc.midPoint
    expect(mid.x).toBeCloseTo(s, 4)
    expect(mid.y).toBeCloseTo(s, 4)
  })

  it('draws Shell as separate face loops when unfilled and as AcGeArea2d with holes when filled', () => {
    // 8 vertices: outer square [0..3] (0,0)-(10,10), inner hole [4..7] (2,2)-(4,4)
    const verts: Array<[number, number, number]> = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [0, 10, 0],
      [2, 2, 0],
      [4, 2, 0],
      [4, 4, 0],
      [2, 4, 0]
    ]
    const faces = [4, 0, 1, 2, 3, -4, 4, 5, 6, 7]
    const shellPayload = new Uint8Array(
      4 + verts.length * 24 + 4 + faces.length * 4
    )
    writeUint32LE(shellPayload, 0, verts.length)
    verts.forEach(([x, y, z], i) => {
      writeDoubleLE(shellPayload, 4 + i * 24, x)
      writeDoubleLE(shellPayload, 12 + i * 24, y)
      writeDoubleLE(shellPayload, 20 + i * 24, z)
    })
    let off = 4 + verts.length * 24
    writeUint32LE(shellPayload, off, faces.length)
    off += 4
    const dv = new DataView(
      shellPayload.buffer,
      shellPayload.byteOffset,
      shellPayload.byteLength
    )
    for (const entry of faces) {
      dv.setInt32(off, entry, true)
      off += 4
    }

    const shellChunk = new Uint8Array(8 + shellPayload.length)
    writeUint32LE(shellChunk, 0, shellChunk.length)
    writeUint32LE(shellChunk, 4, AcDbProxyGraphicType.Shell)
    shellChunk.set(shellPayload, 8)

    // Unfilled: 2 separate closed loops (not concatenated!)
    const unfilledStream = new Uint8Array(8 + shellChunk.length)
    unfilledStream.set(shellChunk, 8)
    const unfilledRenderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      lines: jest.fn(() => ({ id: 'lines' })),
      area: jest.fn(() => ({ id: 'area' })),
      group: jest.fn(() => ({ id: 'group' }))
    }
    new AcDbProxyGraphic(unfilledStream).worldDraw(unfilledRenderer as never)
    expect(unfilledRenderer.lines).toHaveBeenCalledTimes(2)

    // Filled: 1 area with 2 loops (outer + hole)
    const fillChunk = new Uint8Array(12)
    writeUint32LE(fillChunk, 0, 12)
    writeUint32LE(fillChunk, 4, AcDbProxyGraphicType.AttributeFill)
    writeUint32LE(fillChunk, 8, 1)
    const filledStream = new Uint8Array(
      8 + fillChunk.length + shellChunk.length
    )
    filledStream.set(fillChunk, 8)
    filledStream.set(shellChunk, 8 + fillChunk.length)
    const filledRenderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      lines: jest.fn(() => ({ id: 'lines' })),
      area: jest.fn(() => ({ id: 'area' })),
      group: jest.fn(() => ({ id: 'group' }))
    }
    new AcDbProxyGraphic(filledStream).worldDraw(filledRenderer as never)
    expect(filledRenderer.area).toHaveBeenCalledTimes(1)
    const areaArg = (filledRenderer.area as jest.Mock).mock.calls[0][0]
    expect(areaArg.loops).toHaveLength(2)
  })

  it('decodes GB18030 Text2 with classic %%c/%%d escapes and computes fallback scanExtents', () => {
    // Text2 payload: insert(24) + normal(24) + dir(24) + padded text + ignoreLen(4) + raw(4) + h/wf/ob(24) + tracking(8)
    // "%%c200\1" in GB18030 with '轴' (0xD6, 0xE1) -> "Ø200\\1轴"
    const textBytes = new Uint8Array([
      0x25, 0x25, 0x63, 0x32, 0x30, 0x30, 0x5c, 0x31, 0xd6, 0xe1, 0x00, 0x00
    ]) // 12 bytes (4-byte aligned)
    const payload = new Uint8Array(72 + textBytes.length + 8 + 24 + 8)
    let p = 0
    writeDoubleLE(payload, p, 100) // insert x
    writeDoubleLE(payload, p + 8, 50) // insert y
    writeDoubleLE(payload, p + 16, 0)
    p += 24
    writeDoubleLE(payload, p + 16, 1) // normal z = 1
    p += 24
    writeDoubleLE(payload, p, 1) // dir x = 1
    p += 24
    payload.set(textBytes, p)
    p += textBytes.length
    writeUint32LE(payload, p, 0) // ignoreLen
    writeUint32LE(payload, p + 4, 0) // raw = 0
    p += 8
    writeDoubleLE(payload, p, 3.5) // height
    writeDoubleLE(payload, p + 8, 0.8) // widthFactor
    writeDoubleLE(payload, p + 16, 0) // oblique
    p += 24
    writeDoubleLE(payload, p, 1) // tracking

    const chunk = new Uint8Array(8 + payload.length)
    writeUint32LE(chunk, 0, chunk.length)
    writeUint32LE(chunk, 4, AcDbProxyGraphicType.Text2)
    chunk.set(payload, 8)
    const stream = new Uint8Array(8 + chunk.length)
    stream.set(chunk, 8)

    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      mtext: jest.fn(() => ({ id: 'mtext' })),
      group: jest.fn(() => ({ id: 'group' }))
    }

    const parser = new AcDbProxyGraphic(stream, { encoding: 'gb18030' })
    parser.worldDraw(renderer as never)
    expect(renderer.mtext).toHaveBeenCalledTimes(1)
    const mtextData = (renderer.mtext as jest.Mock).mock.calls[0][0]
    expect(mtextData.text).toBe('Ø200\\\\1轴')

    // Also verify primitive-based scanExtents fallback when no EXTENTS chunk exists
    const extents = parser.scanExtents()
    expect(extents).toBeDefined()
    expect(extents![0].x).toBeCloseTo(100, 5)
    expect(extents![0].y).toBeCloseTo(50, 5)
    expect(extents![1].x).toBeGreaterThan(100)
    expect(extents![1].y).toBeCloseTo(53.5, 5)
  })

  describe('text angles', () => {
    type Vec = [number, number, number]
    interface TextOptions {
      direction: Vec
      normal?: Vec
      oblique?: number
      upsideDown?: boolean
    }
    const { Text, Text2, UnicodeText, UnicodeText2 } = AcDbProxyGraphicType
    const textTypes = [Text, Text2, UnicodeText, UnicodeText2]

    function doubles(...values: number[]): Uint8Array {
      return new Uint8Array(new Float64Array(values).buffer)
    }
    function longs(...values: number[]): Uint8Array {
      return new Uint8Array(new Uint32Array(values).buffer)
    }
    function concat(...parts: Uint8Array[]): Uint8Array {
      const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
      let offset = 0
      for (const part of parts) {
        out.set(part, offset)
        offset += part.length
      }
      return out
    }
    function chunk(type: number, ...payload: Uint8Array[]): Uint8Array {
      const data = concat(...payload)
      return concat(longs(8 + data.length, type), data)
    }
    function stream(...chunks: Uint8Array[]): Uint8Array {
      return concat(new Uint8Array(8), ...chunks)
    }

    /** `M0921` at (10, 20), 2 high. */
    function textChunk(type: AcDbProxyGraphicType, options: TextOptions) {
      const { direction, normal = [0, 0, 1], oblique = 0 } = options
      const placement = doubles(10, 20, 0, ...normal, ...direction)
      const wide = type === UnicodeText || type === UnicodeText2
      // Ends with a zero and is padded to four bytes.
      const text = wide
        ? new Uint8Array(Uint16Array.from('M0921\0', charCode).buffer)
        : Uint8Array.from('M0921\0\0\0', charCode)
      const size = doubles(2, 1, oblique)
      return type === Text || type === UnicodeText
        ? chunk(type, placement, size, text)
        : chunk(
            type,
            placement,
            text,
            longs(5, 0),
            size,
            doubles(1), // tracking
            longs(0, options.upsideDown ? 1 : 0, 0, 0, 0)
          )
    }
    function charCode(char: string) {
      return char.charCodeAt(0)
    }

    /** Row-major, as the stream has it. */
    function matrixChunk(...rows: number[]): Uint8Array {
      return chunk(AcDbProxyGraphicType.PushMatrix, doubles(...rows))
    }
    const quarterTurn = matrixChunk(
      ...[0, -1, 0, 0],
      ...[1, 0, 0, 0],
      ...[0, 0, 1, 0],
      ...[0, 0, 0, 1]
    )
    const mirrorX = matrixChunk(
      ...[-1, 0, 0, 0],
      ...[0, 1, 0, 0],
      ...[0, 0, 1, 0],
      ...[0, 0, 0, 1]
    )

    function draw(...chunks: Uint8Array[]) {
      const mtext = jest.fn((_data: AcGiMTextData, _style: AcGiTextStyle) => ({
        id: 'mtext'
      }))
      const renderer = {
        subEntityTraits: {
          color: { clone: () => ({}) },
          lineType: { name: 'Continuous', definitionLines: [] },
          lineTypeScale: 1,
          lineWeight: -3,
          layer: '0',
          thickness: 0
        },
        mtext,
        group: jest.fn(() => ({ id: 'group' }))
      }
      new AcDbProxyGraphic(stream(...chunks)).worldDraw(renderer as never)
      expect(mtext).toHaveBeenCalledTimes(1)
      const [data, style] = mtext.mock.calls[0]
      expect(data.text).toBe('M0921')
      return { data, style }
    }
    function size(...chunks: Uint8Array[]) {
      const [min, max] = new AcDbProxyGraphic(stream(...chunks)).scanExtents()!
      return { min, max, x: max.x - min.x, y: max.y - min.y }
    }

    it.each(textTypes)('gives text of type %i a rotation in radians', type => {
      for (const angle of [0, Math.PI / 6, Math.PI / 2, -Math.PI / 4]) {
        const direction: Vec = [Math.cos(angle), Math.sin(angle), 0]
        const { data } = draw(textChunk(type, { direction }))
        expect(data.rotation).toBeCloseTo(angle, 10)
      }
    })

    it.each(textTypes)('gives text of type %i its slant in degrees', type => {
      const { data, style } = draw(
        textChunk(type, { direction: [0, 1, 0], oblique: Math.PI / 12 })
      )
      expect(style.obliqueAngle).toBeCloseTo(15, 10)
      expect(data.rotation).toBeCloseTo(Math.PI / 2, 10)
    })

    it('adds half a turn to upside-down text', () => {
      const { data } = draw(
        textChunk(Text2, { direction: [1, 0, 0], upsideDown: true })
      )
      expect(data.rotation).toBeCloseTo(Math.PI, 10)
    })

    it('turns text by the matrices it stands under', () => {
      const direction: Vec = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6), 0]
      const text = textChunk(UnicodeText2, { direction })

      const once = draw(quarterTurn, text)
      expect(once.data.rotation).toBeCloseTo((Math.PI * 2) / 3, 10)
      expect(once.data.position).toMatchObject({ x: -20, y: 10, z: 0 })

      const twice = draw(quarterTurn, quarterTurn, text)
      expect(twice.data.rotation).toBeCloseTo((-Math.PI * 5) / 6, 10)

      const mirrored = draw(mirrorX, text)
      expect(mirrored.data.rotation).toBeCloseTo((Math.PI * 5) / 6, 10)
    })

    it('measures text along its direction', () => {
      const flat = size(textChunk(Text2, { direction: [1, 0, 0] }))
      expect(flat.x).toBeGreaterThan(flat.y)
      expect(flat.y).toBeCloseTo(2, 10)

      // The box of a text turned by 90 degrees is the same box, turned.
      const upright = size(textChunk(Text2, { direction: [0, 1, 0] }))
      expect(upright.x).toBeCloseTo(flat.y, 10)
      expect(upright.y).toBeCloseTo(flat.x, 10)
      expect(upright.max.x).toBeCloseTo(10, 10)
      expect(upright.min.y).toBeCloseTo(20, 10)

      const turned = size(
        quarterTurn,
        textChunk(Text2, { direction: [1, 0, 0] })
      )
      expect(turned.x).toBeCloseTo(flat.y, 10)
      expect(turned.y).toBeCloseTo(flat.x, 10)
    })
  })
})

describe('AcDbProxyEntity', () => {
  it('draws proxy graphics in subWorldDraw', () => {
    setupWorkingDatabase()
    const entity = new AcDbProxyEntity()
    entity.setProxyGraphic(
      buildPolylineProxyGraphic([
        [0, 0, 0],
        [5, 5, 0]
      ])
    )
    entity.originalDxfName = 'CUSTOM_ENTITY'
    entity.objectId = 'A1'

    const groupResult = { id: 'proxy-group' }
    const lineResult: { id: string; objectId?: string } = { id: 'line' }
    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      lines: jest.fn(() => lineResult),
      group: jest.fn(() => groupResult)
    }

    expect(entity.subWorldDraw(renderer as never)).toBe(groupResult)
    expect(renderer.group).toHaveBeenCalled()
    // Child drawables carry the entity handle so renderers never treat
    // them as handle-less, shareable linetype glyphs.
    expect(lineResult.objectId).toBe('A1')
  })

  it('returns geometric extents from EXTENTS chunks', () => {
    setupWorkingDatabase()
    const entity = new AcDbProxyEntity()
    entity.setProxyGraphic(buildExtentsProxyGraphic([0, 0, 0], [10, 20, 0]))
    const extents = entity.geometricExtents
    expect(extents.min).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(extents.max).toMatchObject({ x: 10, y: 20, z: 0 })
  })

  it('returns entity origins or extents corners as grip points', () => {
    setupWorkingDatabase()
    const entity = new AcDbProxyEntity()
    entity.setEntityOrigins([new AcGePoint3d(1, 2, 3)])

    expect(entity.subGetGripPoints()).toEqual([entity.entityOrigins[0]])

    const extentsEntity = new AcDbProxyEntity()
    extentsEntity.setProxyGraphic(
      buildExtentsProxyGraphic([0, 0, 0], [10, 20, 0])
    )
    const grips = extentsEntity.subGetGripPoints()

    expect(grips).toHaveLength(2)
    expect(grips[0]).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(grips[1]).toMatchObject({ x: 10, y: 20, z: 0 })
  })

  it('transformBy applies a world transform when entity origins are absent', () => {
    setupWorkingDatabase()
    const entity = new AcDbProxyEntity()
    entity.setProxyGraphic(
      buildPolylineProxyGraphic([
        [0, 0, 0],
        [10, 0, 0]
      ])
    )

    entity.transformBy(new AcGeMatrix3d().makeTranslation(5, 0, 0))

    const renderer = {
      subEntityTraits: {
        color: { clone: () => ({}) },
        lineType: { name: 'Continuous', definitionLines: [] },
        lineTypeScale: 1,
        lineWeight: -3,
        layer: '0',
        thickness: 0
      },
      lines: jest.fn(() => ({ id: 'line', applyMatrix: jest.fn() })),
      group: jest.fn(entities => ({
        id: 'group',
        applyMatrix: jest.fn(function (
          this: { applyMatrix: jest.Mock },
          matrix
        ) {
          entities.forEach((child: { applyMatrix?: jest.Mock }) =>
            child.applyMatrix?.(matrix)
          )
        })
      }))
    }

    entity.subWorldDraw(renderer as never)
    const points = (renderer.lines as jest.Mock).mock
      .calls[0][0] as AcGePoint3d[]
    expect(points[0]).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(points[1]).toMatchObject({ x: 10, y: 0, z: 0 })
    expect(renderer.group).toHaveBeenCalled()
    const group = (renderer.group as jest.Mock).mock.results[0].value
    expect(group.applyMatrix).toHaveBeenCalledTimes(1)
  })

  it('transformBy updates geometric extents when entity origins are absent', () => {
    setupWorkingDatabase()
    const entity = new AcDbProxyEntity()
    entity.setProxyGraphic(buildExtentsProxyGraphic([0, 0, 0], [10, 20, 0]))

    entity.transformBy(new AcGeMatrix3d().makeTranslation(5, 0, 0))

    const extents = entity.geometricExtents
    expect(extents.min).toMatchObject({ x: 5, y: 0, z: 0 })
    expect(extents.max).toMatchObject({ x: 15, y: 20, z: 0 })
  })
})
