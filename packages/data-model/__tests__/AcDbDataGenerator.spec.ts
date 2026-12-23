import { AcCmTransparency } from '@mlightcad/common'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import { AcDbDatabase } from '../src/database/AcDbDatabase'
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
})
