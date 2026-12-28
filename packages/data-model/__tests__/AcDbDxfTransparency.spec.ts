import { AcCmTransparency } from '@mlightcad/common'
import { AcGePoint3d } from '@mlightcad/geometry-engine'

import { acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbFileType } from '../src/database/AcDbDatabaseConverterManager'
import { AcDbLine } from '../src/entity/AcDbLine'

async function readDxf(text: string) {
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  await db.read(text, { readOnly: false }, AcDbFileType.DXF)
  return db
}

function records(dxf: string, type: string): string[][] {
  const lines = dxf.split(/\r?\n/)
  const result: string[][] = []
  let current: string[] | undefined
  for (let i = 0; i + 1 < lines.length; i += 2) {
    if (lines[i] === '0') {
      current = lines[i + 1] === type ? [] : undefined
      if (current) result.push(current)
    } else if (current) {
      current.push(lines[i], lines[i + 1])
    }
  }
  return result
}

function values(record: string[], code: number): string[] {
  const result: string[] = []
  for (let i = 0; i + 1 < record.length; i += 2) {
    if (record[i] === String(code)) result.push(record[i + 1])
  }
  return result
}

function createDb() {
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  db.createDefaultData()
  db.version = 'AC1032'
  const transparencies = [
    new AcCmTransparency(),
    AcCmTransparency.fromString('ByBlock'),
    new AcCmTransparency(128)
  ]
  transparencies.forEach((transparency, i) => {
    const line = new AcDbLine(
      new AcGePoint3d(0, i, 0),
      new AcGePoint3d(10, i, 0)
    )
    line.transparency = transparency
    db.tables.blockTable.modelSpace.appendEntity(line)
  })
  return db
}

describe('DXF transparency encoding', () => {
  it('writes entity transparency as AutoCAD does and reads it back', async () => {
    const db = createDb()
    const dxf = db.dxfOut() as string
    const lines = records(dxf, 'LINE')
    expect(lines.map(line => values(line, 440))).toEqual([
      [],
      ['16777216'],
      ['33554560']
    ])
    expect(dxf).toContain('$CETRANSPARENCY\n440\n0\n')

    const read = await readDxf(dxf)
    const entities = [...read.tables.blockTable.modelSpace.newIterator()]
    expect(entities.map(entity => entity.transparency.toString())).toEqual([
      'ByLayer',
      'ByBlock',
      '128'
    ])
  })

  it('stores layer transparency in AcCmTransparency extended data', async () => {
    const db = createDb()
    const initial = db.dxfOut() as string
    for (const layer of records(initial, 'LAYER')) {
      expect(values(layer, 440)).toEqual([])
      expect(values(layer, 1001)).not.toContain('AcCmTransparency')
    }

    db.tables.layerTable.getAt('0')!.transparency = new AcCmTransparency(100)
    const dxf = db.dxfOut() as string
    const layer = records(dxf, 'LAYER').find(
      record => values(record, 2)[0] === '0'
    )!
    expect(values(layer, 440)).toEqual([])
    expect(layer.join('|')).toContain('1001|AcCmTransparency|1071|33554532')
    expect(
      records(dxf, 'APPID').some(
        record => values(record, 2)[0] === 'AcCmTransparency'
      )
    ).toBe(true)

    const old = db.dxfOut(undefined, 16, 'AC1015') as string
    expect(old).not.toContain('1001\nAcCmTransparency')

    const read = await readDxf(dxf)
    const readLayer = read.tables.layerTable.getAt('0')!
    expect(readLayer.transparency.isByAlpha).toBe(true)
    expect(readLayer.transparency.alpha).toBe(100)

    readLayer.transparency = new AcCmTransparency(50)
    const changed = read.dxfOut() as string
    expect(changed.match(/1001\nAcCmTransparency\n1071\n\d+/g)).toEqual([
      '1001\nAcCmTransparency\n1071\n33554482'
    ])

    readLayer.transparency = new AcCmTransparency()
    const reset = await readDxf(read.dxfOut() as string)
    expect(reset.tables.layerTable.getAt('0')!.transparency.isByLayer).toBe(
      true
    )
  })

  it('still reads legacy layer transparency from group 440', async () => {
    const db = createDb()
    db.tables.layerTable.getAt('0')!.transparency = new AcCmTransparency(100)
    const dxf = (db.dxfOut() as string).replace(
      '1001\nAcCmTransparency\n1071\n33554532\n',
      ''
    )
    const layerIndex = dxf.indexOf('100\nAcDbLayerTableRecord\n2\n0\n')
    expect(layerIndex).toBeGreaterThanOrEqual(0)
    const insertAt = layerIndex + '100\nAcDbLayerTableRecord\n2\n0\n'.length
    const legacy =
      dxf.slice(0, insertAt) + '440\n33554532\n' + dxf.slice(insertAt)
    const read = await readDxf(legacy)
    expect(read.tables.layerTable.getAt('0')!.transparency.alpha).toBe(100)
  })
})
