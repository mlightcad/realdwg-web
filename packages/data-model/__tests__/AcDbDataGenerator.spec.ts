import { AcCmTransparency } from '@mlightcad/common'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbPolyline } from '../src/entity'
import { AcDbDataGenerator } from '../src/misc/AcDbDataGenerator'
import { acdbHostApplicationServices } from '../src/base/AcDbHostApplicationServices'

describe('AcDbDataGenerator', () => {
  it('creates default records and arrow block', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    const generator = new AcDbDataGenerator(db)

    generator.createDefaultLayer()
    expect(db.tables.layerTable.getAt('0')?.name).toBe('0')

    generator.createDefaultLineType()
    expect(db.tables.linetypeTable.getAt('ByBlock')).toBeDefined()
    expect(db.tables.linetypeTable.getAt('ByLayer')).toBeDefined()
    expect(db.tables.linetypeTable.getAt('Continuous')).toBeDefined()

    generator.createDefaultTextStyle()
    expect(db.tables.textStyleTable.getAt('Standard')).toBeDefined()

    generator.createDefaultDimStyle()
    expect(db.tables.dimStyleTable.getAt('Standard')).toBeDefined()

    generator.createDefaultLayout()
    expect(db.objects.layout.getAt('Model')).toBeDefined()

    generator.createArrowBlock()
    generator.createArrowBlock()
    expect(db.tables.blockTable.getAt('_CAXARROW')).toBeDefined()
  })

  it('authors generated arrow blocks independently of the current properties', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    db.clayer = 'CURRENT'
    db.hplayer = 'HATCH'
    db.celtype = 'DASHED'
    db.celweight = AcGiLineWeight.LineWeight100
    db.celtscale = 5
    db.hptransparency = AcCmTransparency.fromString('127')
    const generator = new AcDbDataGenerator(db)

    const arrowBlockNames = [
      '_CAXARROW',
      '_CLOSEDFILLED',
      '_CLOSED',
      '_CLOSEDBLANK',
      '_OPEN',
      '_OPEN30',
      '_OPEN90',
      '_OBLIQUE',
      '_ARCHTICK',
      '_DOT',
      '_DOTSMALL',
      '_SMALL',
      '_DOTBLANK',
      '_BOXFILLED',
      '_BOXBLANK',
      '_DATUMFILLED',
      '_DATUMBLANK',
      '_ORIGIN',
      '_ORIGIN2',
      '_INTEGRAL',
      '_UNKNOWN'
    ]
    for (const name of arrowBlockNames) {
      generator.ensureArrowBlock(name)
      const entities = db.tables.blockTable.getAt(name)!.newIterator().toArray()
      expect(entities.length).toBeGreaterThan(0)
      // Layer 0 inside a block follows the layer of whatever references the
      // block. Any other layer ties the arrowhead to that layer's state.
      for (const entity of entities) {
        expect(entity.layer).toBe('0')
        expect(entity.color.isByBlock).toBe(true)
        expect(entity.lineType).toBe('ByBlock')
        expect(entity.lineWeight).toBe(AcGiLineWeight.ByBlock)
        expect(entity.linetypeScale).toBe(1)
        expect(entity.transparency.isByLayer).toBe(true)
      }
    }
  })

  it.each([
    // name, entity types, extents [minX, minY, maxX, maxY]
    ['_CLOSEDFILLED', ['Hatch'], [-1, -1 / 6, 0, 1 / 6]],
    ['_CLOSED', ['Polyline', 'Line'], [-1, -1 / 6, 0, 1 / 6]],
    ['_CLOSEDBLANK', ['Polyline'], [-1, -1 / 6, 0, 1 / 6]],
    ['_OPEN', ['Line', 'Line', 'Line'], [-1, -1 / 6, 0, 1 / 6]],
    // Same lines as the _Open30 block stored in AutoCAD drawings.
    ['_OPEN30', ['Line', 'Line', 'Line'], [-1, -0.26794919, 0, 0.26794919]],
    ['_OPEN90', ['Line', 'Line', 'Line'], [-1, -0.5, 0, 0.5]],
    ['_OBLIQUE', ['Line'], [-0.5, -0.5, 0.5, 0.5]],
    ['_DOTBLANK', ['Circle', 'Line'], [-1, -0.5, 0.5, 0.5]],
    ['_SMALL', ['Circle'], [-0.25, -0.25, 0.25, 0.25]],
    ['_ORIGIN', ['Circle', 'Line'], [-1, -0.5, 0.5, 0.5]],
    ['_ORIGIN2', ['Circle', 'Circle', 'Line'], [-1, -0.5, 0.5, 0.5]],
    ['_BOXFILLED', ['Hatch', 'Line'], [-1, -0.5, 0.5, 0.5]],
    ['_BOXBLANK', ['Polyline', 'Line'], [-1, -0.5, 0.5, 0.5]],
    ['_DATUMFILLED', ['Hatch'], [-1, -0.57735, 0, 0.57735]],
    ['_DATUMBLANK', ['Polyline'], [-1, -0.57735, 0, 0.57735]],
    ['_INTEGRAL', ['Arc', 'Arc'], [-0.35355, -0.35355, 0.35355, 0.35355]]
  ])('generates the %s geometry', (name, types, extents) => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    new AcDbDataGenerator(db).ensureArrowBlock(name)

    const entities = db.tables.blockTable.getAt(name)!.newIterator().toArray()
    expect(entities.map(entity => entity.type)).toEqual(types)
    const box = entities[0].geometricExtents.clone()
    entities.slice(1).forEach(entity => box.union(entity.geometricExtents))
    const actual = [box.min.x, box.min.y, box.max.x, box.max.y]
    extents.forEach((value, index) =>
      expect(actual[index]).toBeCloseTo(value, 4)
    )
  })

  it('generates dots and the architectural tick as wide polylines', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    const generator = new AcDbDataGenerator(db)

    const widePolyline = (name: string) => {
      generator.ensureArrowBlock(name)
      const entities = db.tables.blockTable.getAt(name)!.newIterator().toArray()
      return entities[0] as AcDbPolyline
    }

    // A width equal to the centerline diameter fills the dot completely.
    for (const [name, radius] of [
      ['_DOT', 0.5],
      ['_DOTSMALL', 0.125]
    ] as const) {
      const dot = widePolyline(name)
      expect(dot).toBeInstanceOf(AcDbPolyline)
      expect(dot.closed).toBe(true)
      expect(dot.getPoint2dAt(0).x).toBeCloseTo(-radius / 2)
      expect(dot.getPoint2dAt(1).x).toBeCloseTo(radius / 2)

      const area = jest.fn((_: unknown) => ({}))
      const offsetRing = jest.fn()
      dot.subWorldDraw({
        subEntityTraits: {},
        area,
        offsetRing,
        lines: () => ({}),
        group: () => ({})
      } as never)
      expect(offsetRing).not.toHaveBeenCalled()
      expect(area).toHaveBeenCalled()
    }

    const tick = widePolyline('_ARCHTICK')
    expect(tick).toBeInstanceOf(AcDbPolyline)
    expect(tick.closed).toBe(false)
    expect(tick.getPoint2dAt(0)).toMatchObject({ x: -0.5, y: -0.5 })
    expect(tick.getPoint2dAt(1)).toMatchObject({ x: 0.5, y: 0.5 })
  })
})
