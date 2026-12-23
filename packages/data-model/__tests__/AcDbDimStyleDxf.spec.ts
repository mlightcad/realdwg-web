import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import {
  AcDbDatabase,
  AcDbDimStyleTableRecord,
  AcDbDimStyleTableRecordAttrs
} from '../src/database'

/** Every variable differs from both the class default and AutoCAD's initial value. */
const ALL_VARIABLES: Partial<AcDbDimStyleTableRecordAttrs> = {
  dimpost: '<>mm',
  dimapost: '<>in',
  dimscale: 2,
  dimasz: 3,
  dimexo: 0.7,
  dimdli: 4,
  dimexe: 1.3,
  dimrnd: 0.5,
  dimdle: 1.5,
  dimtp: 0.1,
  dimtm: 0.2,
  dimtxt: 3.5,
  dimcen: -1.5,
  dimtsz: 1.25,
  dimaltf: 0.04,
  dimlfac: 10,
  dimtvp: 0.6,
  dimtfac: 0.8,
  dimgap: 0.9,
  dimtfill: 2,
  dimtfillclr: 4,
  dimaltrnd: 0.25,
  dimtol: 1,
  dimlim: 1,
  dimtih: 0,
  dimtoh: 0,
  dimtxtdirection: 1,
  dimse1: 1,
  dimse2: 1,
  dimtad: 1,
  dimzin: 8,
  dimazin: 2,
  dimalt: 1,
  dimaltd: 5,
  dimtofl: 1,
  dimsah: 1,
  dimtix: 1,
  dimsoxd: 1,
  dimclrd: 1,
  dimclre: 256,
  dimclrt: 3,
  dimadec: 1,
  dimdec: 1,
  dimtdec: 3,
  dimaltu: 4,
  dimalttd: 6,
  dimaunit: 1,
  dimfrac: 2,
  dimlunit: 4,
  dimdsep: ',',
  dimtmove: 2,
  dimjust: 1,
  dimsd1: 1,
  dimsd2: 1,
  dimtolj: 2,
  dimtzin: 4,
  dimaltz: 8,
  dimalttz: 12,
  dimupt: 1,
  dimatfit: 1,
  dimldrblk: '_OPEN30',
  dimblk: '_DOT',
  dimblk1: '_OBLIQUE',
  dimblk2: '_ARCHTICK',
  dimlwd: 50,
  dimlwe: 25,
  dimfxl: 7,
  dimfxlon: 1,
  dimjogang: 1.2,
  dimarcsym: 1
}

function createDatabase(attrs: Partial<AcDbDimStyleTableRecordAttrs>) {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  const style = new AcDbDimStyleTableRecord({ name: 'S', ...attrs })
  db.tables.dimStyleTable.add(style)
  return { db, style }
}

async function readDatabase(dxf: string) {
  const db = new AcDbDatabase()
  await db.read(new TextEncoder().encode(dxf).buffer as never, {
    readOnly: true
  })
  return db
}

async function roundTrip(
  attrs: Partial<AcDbDimStyleTableRecordAttrs>,
  version: string
) {
  const { db } = createDatabase(attrs)
  const read = await readDatabase(db.dxfOut(undefined, 16, version) as string)
  return read.tables.dimStyleTable.getAt('S')!
}

function pick(
  style: AcDbDimStyleTableRecord,
  keys: (keyof AcDbDimStyleTableRecordAttrs)[]
) {
  return Object.fromEntries(
    keys.map(key => [key, style[key as keyof AcDbDimStyleTableRecord]])
  )
}

/** Group codes of the style record, in order. */
function writtenCodes(version: string) {
  const { db, style } = createDatabase(ALL_VARIABLES)
  const filer = new AcDbDxfFiler({ database: db, version })
  style.dxfOutFields(filer)
  const lines = filer.toString().split('\n')
  return lines.filter((_, index) => index % 2 === 0).map(Number)
}

describe('DIMSTYLE in DXF', () => {
  it('round-trips every variable', async () => {
    const style = await roundTrip(ALL_VARIABLES, 'AC1032')
    const keys = Object.keys(
      ALL_VARIABLES
    ) as (keyof AcDbDimStyleTableRecordAttrs)[]
    expect(pick(style, keys)).toEqual(ALL_VARIABLES)
  })

  it('writes DIMTOL and DIMALTD under their own codes', () => {
    const { db, style } = createDatabase({ dimtol: 1, dimaltd: 5 })
    const filer = new AcDbDxfFiler({ database: db, version: 'AC1032' })
    style.dxfOutFields(filer)
    expect(filer.toString()).toContain('\n71\n1\n')
    expect(filer.toString()).toContain('\n171\n5\n')
  })

  it('writes only the variables the target version has', () => {
    const r12 = writtenCodes('AC1009')
    expect(Math.max(...r12)).toBe(178)
    expect(r12).toEqual(expect.arrayContaining([5, 6, 7]))
    for (const code of [49, 50, 69, 79, 90, 148]) {
      expect(r12).not.toContain(code)
    }

    const r14 = writtenCodes('AC1014')
    expect(r14).toEqual(expect.arrayContaining([5, 6, 7, 270, 287, 340]))
    for (const code of [69, 79, 148, 179, 276, 277, 278, 279, 289, 342, 371]) {
      expect(r14).not.toContain(code)
    }

    const r2000 = writtenCodes('AC1015')
    expect(r2000).toEqual(expect.arrayContaining([79, 277, 289, 340, 371]))
    for (const code of [5, 6, 7, 49, 69, 90, 270, 287, 290, 295]) {
      expect(r2000).not.toContain(code)
    }
  })

  it('keeps arrow blocks, units and text fit in R14', async () => {
    const style = await roundTrip(ALL_VARIABLES, 'AC1014')
    expect(
      pick(style, ['dimblk', 'dimblk1', 'dimblk2', 'dimlunit', 'dimfrac'])
    ).toEqual({
      dimblk: '_DOT',
      dimblk1: '_OBLIQUE',
      dimblk2: '_ARCHTICK',
      dimlunit: 4,
      dimfrac: 2
    })
    expect(pick(style, ['dimtmove', 'dimclrd', 'dimtsz'])).toEqual({
      dimtmove: 2,
      dimclrd: 1,
      dimtsz: 1.25
    })
  })

  it('writes true colors as the closest color index', async () => {
    const packed = ((0xc2 << 24) | 0xfe0101) >> 0
    const style = await roundTrip({ dimclrd: packed }, 'AC1032')
    expect(style.dimclrd).toBe(1)
  })

  it('assumes AutoCAD initial values for variables missing from a file', async () => {
    const { db } = createDatabase({})
    const dxf = db.dxfOut(undefined, 16, 'AC1032') as string
    // A record as AutoCAD writes it when no variable was changed.
    const record = dxf.match(/\n2\nS\n70\n0\n([\s\S]*?)\n0\n([A-Z])/)!
    const read = await readDatabase(
      dxf.replace(record[0], '\n2\nS\n70\n0\n41\n0.5\n0\n' + record[2])
    )
    const style = read.tables.dimStyleTable.getAt('S')!
    expect(
      pick(style, ['dimasz', 'dimtxt', 'dimgap', 'dimtih', 'dimaltf'])
    ).toEqual({
      dimasz: 0.5,
      dimtxt: 0.18,
      dimgap: 0.09,
      dimtih: 1,
      dimaltf: 25.4
    })
  })

  it('creates missing arrow blocks in a database that is not the working one', () => {
    const { db } = createDatabase({ dimblk: '_DOT' })
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    db.dxfOut(undefined, 16, 'AC1032')
    const block = db.tables.blockTable.getAt('_DOT')!
    expect(block.database).toBe(db)
    for (const entity of block.newIterator()) {
      expect(entity.database).toBe(db)
    }
  })
})
