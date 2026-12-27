import { AcCmColor } from '@mlightcad/common'
import { AcGePoint3d } from '@mlightcad/geometry-engine'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import {
  AcDbDatabase,
  AcDbDimStyleTableRecord,
  AcDbDimStyleTableRecordAttrs,
  AcDbLayerTableRecord,
  AcDbLinetypeTableRecord
} from '../src/database'
import {
  AcDbAlignedDimension,
  AcDbBlockReference,
  AcDbEntity,
  AcDbLeader,
  AcDbLine,
  AcDbMText,
  AcDbRadialDimension
} from '../src/entity'
import { AcDbRenderingCache, acdbWriteDimStyleOverrides } from '../src/misc'

const LINETYPES = ['DIMLINE', 'EXT1', 'EXT2']

function createDatabase(attrs: Partial<AcDbDimStyleTableRecordAttrs> = {}) {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  for (const name of LINETYPES) {
    db.tables.linetypeTable.add(
      new AcDbLinetypeTableRecord({
        name,
        standardFlag: 0,
        description: '',
        totalPatternLength: 0
      })
    )
  }
  db.tables.layerTable.add(
    new AcDbLayerTableRecord({
      name: 'HEAVY',
      linetype: 'EXT1',
      lineWeight: AcGiLineWeight.LineWeight100,
      color: new AcCmColor().setRGBValue(0xff0000),
      standardFlags: 0,
      isOff: false,
      isPlottable: true
    })
  )
  const style = new AcDbDimStyleTableRecord({ name: 'S', ...attrs })
  db.tables.dimStyleTable.add(style)
  return { db, style }
}

function addAlignedDimension(db: AcDbDatabase) {
  const dim = new AcDbAlignedDimension(
    new AcGePoint3d(0, 0, 0),
    new AcGePoint3d(100, 0, 0),
    new AcGePoint3d(50, 20, 0)
  )
  dim.dimensionStyleName = 'S'
  db.tables.blockTable.modelSpace.appendEntity(dim)
  return dim
}

function blockEntities(dim: AcDbAlignedDimension | AcDbRadialDimension) {
  return [...dim.createDimBlock('*D1').newIterator()]
}

const lineProperties = (entity: AcDbEntity) => [
  entity.lineType,
  entity.lineWeight
]

describe('dimension line linetype and lineweight', () => {
  it('uses the style for dimension and extension lines', () => {
    const { db } = createDatabase({
      dimltype: 'DIMLINE',
      dimltex1: 'EXT1',
      dimltex2: 'EXT2',
      dimlwd: 50,
      dimlwe: 25
    })
    const lines = blockEntities(addAlignedDimension(db)).filter(
      entity => entity instanceof AcDbLine
    )
    expect(lines.map(lineProperties)).toEqual([
      ['DIMLINE', 50],
      ['EXT1', 25],
      ['EXT2', 25]
    ])
  })

  it('keeps DIMLTEX2 on the second extension line when DIMSE1 is set', () => {
    const { db } = createDatabase({
      dimltex1: 'EXT1',
      dimltex2: 'EXT2',
      dimse1: 1
    })
    const lines = blockEntities(addAlignedDimension(db)).filter(
      entity => entity instanceof AcDbLine
    )
    expect(lines.map(line => line.lineType)).toEqual(['ByBlock', 'EXT2'])
  })

  it('gives arrowheads DIMCLRD and DIMLWD but not DIMLTYPE', () => {
    const { db } = createDatabase({
      dimltype: 'DIMLINE',
      dimlwd: 50,
      dimclrd: 1
    })
    const arrows = blockEntities(addAlignedDimension(db)).filter(
      entity => entity instanceof AcDbBlockReference
    )
    expect(arrows).toHaveLength(2)
    for (const arrow of arrows) {
      expect(arrow.color.colorIndex).toBe(1)
      expect(lineProperties(arrow)).toEqual(['ByBlock', 50])
    }
  })

  it('does not take CELTYPE, CELWEIGHT or CELTSCALE', () => {
    const { db } = createDatabase()
    const dim = addAlignedDimension(db)
    db.celtype = 'EXT2'
    db.celweight = AcGiLineWeight.LineWeight100
    db.celtscale = 5
    const entities = blockEntities(dim)
    expect(entities.some(entity => entity instanceof AcDbMText)).toBe(true)
    for (const entity of entities) {
      expect(lineProperties(entity)).toEqual([
        'ByBlock',
        AcGiLineWeight.ByBlock
      ])
      expect(entity.linetypeScale).toBe(1)
    }
  })

  it('applies DSTYLE overrides, where a null handle means ByBlock', () => {
    const { db } = createDatabase({ dimltex1: 'EXT1', dimltex2: 'EXT2' })
    const dim = addAlignedDimension(db)
    const handleOf = (name: string) =>
      db.tables.linetypeTable.getAt(name)!.objectId
    acdbWriteDimStyleOverrides(dim, [
      { code: 345, value: handleOf('DIMLINE') },
      { code: 346, value: '0' },
      { code: 347, value: 'FFFFFF' },
      { code: 371, value: 70 }
    ])
    const lines = blockEntities(dim).filter(
      entity => entity instanceof AcDbLine
    )
    expect(lines.map(lineProperties)).toEqual([
      ['DIMLINE', 70],
      ['ByBlock', AcGiLineWeight.ByBlock],
      ['EXT2', AcGiLineWeight.ByBlock]
    ])
  })
})

describe('leader linetype and lineweight', () => {
  function createRenderer() {
    const drawn: unknown[] = []
    const renderer = {
      context: {},
      subEntityTraits: {
        color: new AcCmColor(),
        lineType: { name: 'ORIGINAL' },
        lineWeight: 5
      } as Record<string, unknown>,
      lines: () => {
        const traits = renderer.subEntityTraits
        drawn.push([
          (traits.lineType as { name: string }).name,
          traits.lineWeight
        ])
        return {}
      },
      area: () => ({}),
      group: () => ({})
    }
    return { renderer, drawn }
  }

  function addLeader(db: AcDbDatabase, hasArrowHead: boolean) {
    const leader = new AcDbLeader()
    leader.appendVertex(new AcGePoint3d(0, 0, 0))
    leader.appendVertex(new AcGePoint3d(10, 0, 0))
    leader.hasArrowHead = hasArrowHead
    leader.dimensionStyle = 'S'
    leader.layer = 'HEAVY'
    db.tables.blockTable.modelSpace.appendEntity(leader)
    return leader
  }

  it('draws the line with DIMLTYPE and DIMLWD and restores the traits', () => {
    const { db } = createDatabase({ dimltype: 'DIMLINE', dimlwd: 50 })
    const leader = addLeader(db, false)
    const { renderer, drawn } = createRenderer()
    leader.subWorldDraw(renderer as never)

    expect(drawn).toEqual([['DIMLINE', 50]])
    expect(renderer.subEntityTraits.lineType).toEqual({ name: 'ORIGINAL' })
    expect(renderer.subEntityTraits.lineWeight).toBe(5)
    expect(leader.directBatchPrimitive).toBeNull()
  })

  it('keeps its own properties and the batch path when they are ByBlock', () => {
    const { db } = createDatabase()
    const leader = addLeader(db, false)
    const { renderer, drawn } = createRenderer()
    leader.subWorldDraw(renderer as never)

    expect(drawn).toEqual([['ORIGINAL', 5]])
    expect(leader.directBatchPrimitive).toBe('lineStrip')
  })

  it.each([
    [50, 50],
    [AcGiLineWeight.ByLayer, AcGiLineWeight.LineWeight100],
    [AcGiLineWeight.ByBlock, AcGiLineWeight.LineWeight030]
  ])('passes DIMLWD %p to the arrowhead as %p', (dimlwd, expected) => {
    const { db } = createDatabase({ dimltype: 'DIMLINE', dimlwd })
    const leader = addLeader(db, true)
    leader.lineType = 'EXT2'
    leader.lineWeight = AcGiLineWeight.LineWeight030
    const drawSpy = jest
      .spyOn(AcDbRenderingCache.instance, 'draw')
      .mockReturnValue({} as never)
    try {
      leader.subWorldDraw(createRenderer().renderer as never)
      expect(drawSpy.mock.calls[0][7]).toMatchObject({
        resolvedLineType: 'EXT2',
        resolvedLineWeight: expected
      })
    } finally {
      drawSpy.mockRestore()
    }
  })
})

describe('DIMLTYPE, DIMLTEX1 and DIMLTEX2 in DXF', () => {
  const attrs = { dimltype: 'DIMLINE', dimltex1: 'EXT1', dimltex2: 'EXT2' }

  it('writes linetype handles from AutoCAD 2007 on', () => {
    const { db, style } = createDatabase(attrs)
    const write = (version: string) => {
      const filer = new AcDbDxfFiler({ database: db, version })
      style.dxfOut(filer)
      return filer.toString()
    }
    const dxf = write('AC1032')
    LINETYPES.forEach((name, index) => {
      const handle = db.tables.linetypeTable.getAt(name)!.objectId
      expect(dxf).toContain(`\n${345 + index}\n${handle}\n`)
    })
    expect(write('AC1015')).not.toMatch(/\n34[567]\n/)
  })

  it('reads linetype handles back as names', async () => {
    const { db } = createDatabase(attrs)
    const dxf = db.dxfOut(undefined, 16, 'AC1032') as string
    const read = new AcDbDatabase()
    await read.read(new TextEncoder().encode(dxf).buffer as never, {
      readOnly: true
    })
    const style = read.tables.dimStyleTable.getAt('S')!
    expect([style.dimltype, style.dimltex1, style.dimltex2]).toEqual(LINETYPES)
  })
})
