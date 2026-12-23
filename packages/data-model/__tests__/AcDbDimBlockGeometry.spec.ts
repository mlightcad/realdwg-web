import { AcGePoint3d } from '@mlightcad/geometry-engine'

import { acdbHostApplicationServices } from '../src/base'
import {
  AcDbDatabase,
  AcDbDimStyleTableRecord,
  AcDbDimStyleTableRecordAttrs
} from '../src/database'
import {
  AcDb3PointAngularDimension,
  AcDbAlignedDimension,
  AcDbArc,
  AcDbBlockReference,
  AcDbDiametricDimension,
  AcDbDimension,
  AcDbLine,
  AcDbRadialDimension
} from '../src/entity'

const point = (x: number, y: number) => new AcGePoint3d(x, y, 0)

function addDimension<T extends AcDbDimension>(
  dim: T,
  attrs: Partial<AcDbDimStyleTableRecordAttrs>
) {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  db.tables.dimStyleTable.add(
    new AcDbDimStyleTableRecord({ name: 'S', dimasz: 2, dimcen: 0, ...attrs })
  )
  dim.dimensionStyleName = 'S'
  db.tables.blockTable.modelSpace.appendEntity(dim)
  return dim
}

const aligned = (attrs: Partial<AcDbDimStyleTableRecordAttrs>, length = 100) =>
  addDimension(
    new AcDbAlignedDimension(point(0, 0), point(length, 0), point(0, 20)),
    attrs
  )

/** Angle between the X axis (first line) and the Y axis, radius 10. */
const angular = (
  attrs: Partial<AcDbDimStyleTableRecordAttrs>,
  swapped = false
) =>
  addDimension(
    swapped
      ? new AcDb3PointAngularDimension(
          point(0, 0),
          point(0, 5),
          point(5, 0),
          point(Math.SQRT1_2 * 10, Math.SQRT1_2 * 10)
        )
      : new AcDb3PointAngularDimension(
          point(0, 0),
          point(5, 0),
          point(0, 5),
          point(Math.SQRT1_2 * 10, Math.SQRT1_2 * 10)
        ),
    attrs
  )

const parts = (dim: AcDbDimension) => [
  ...dim.createDimBlock('*D1').newIterator()
]
const lines = (dim: AcDbDimension) =>
  parts(dim).filter((part): part is AcDbLine => part instanceof AcDbLine)
const arrows = (dim: AcDbDimension) =>
  parts(dim).filter(
    (part): part is AcDbBlockReference => part instanceof AcDbBlockReference
  )
const arcs = (dim: AcDbDimension) =>
  parts(dim).filter((part): part is AcDbArc => part instanceof AcDbArc)

const xRange = (line: AcDbLine) =>
  [line.startPoint.x, line.endPoint.x].map(x => Math.round(x * 1e6) / 1e6)

describe('dimension lines at arrowheads', () => {
  it.each([
    ['', [2, 98]],
    ['_DOTBLANK', [2, 98]],
    ['CUSTOM', [2, 98]],
    ['_ARCHTICK', [0, 100]],
    ['_DOTSMALL', [0, 100]],
    ['_NONE', [0, 100]]
  ])('ends the line at the back of %p', (dimblk, range) => {
    expect(xRange(lines(aligned({ dimblk }))[0])).toEqual(range)
  })

  it('applies DIMDLE only where the line runs through a tick', () => {
    expect(xRange(lines(aligned({ dimdle: 3 }))[0])).toEqual([2, 98])
    expect(xRange(lines(aligned({ dimdle: 3, dimtsz: 1 }))[0])).toEqual([
      -3, 103
    ])
    expect(
      xRange(lines(aligned({ dimdle: 3, dimsah: 1, dimblk1: '_OBLIQUE' }))[0])
    ).toEqual([-3, 98])
  })

  it('keeps the full line when the arrowheads do not fit', () => {
    expect(xRange(lines(aligned({}, 3))[0])).toEqual([0, 3])
  })

  it('ends radius and diameter lines at the back of the arrowhead', () => {
    const radial = addDimension(
      new AcDbRadialDimension(point(0, 0), point(10, 0), 0),
      {}
    )
    expect(xRange(lines(radial)[0])).toEqual([0, 8])

    const diametric = addDimension(
      new AcDbDiametricDimension(point(10, 0), point(-10, 0), 0),
      { dimdle: 3 }
    )
    expect(xRange(lines(diametric)[0])).toEqual([-8, 8])
  })

  it('ends the arc one chord of the arrow size before the arrow point', () => {
    const dim = angular({})
    const [arc] = arcs(dim)
    const inset = 2 * Math.asin(0.1)
    expect(arc.startAngle).toBeCloseTo(inset)
    expect(arc.endAngle).toBeCloseTo(Math.PI / 2 - inset)

    // The back of each arrowhead is at the end of the arc.
    const ends = [arc.startAngle, arc.endAngle]
    arrows(dim).forEach((arrow, index) => {
      expect(arrow.position.x - 2 * Math.cos(arrow.rotation)).toBeCloseTo(
        10 * Math.cos(ends[index])
      )
      expect(arrow.position.y - 2 * Math.sin(arrow.rotation)).toBeCloseTo(
        10 * Math.sin(ends[index])
      )
    })
  })
})

describe('dimensions saved by AutoCAD', () => {
  it('has the same linear dimension line', () => {
    const dim = addDimension(
      new AcDbAlignedDimension(
        point(-1069.059, 4152.277),
        point(-791.191, 4152.277),
        point(-791.191, 2783.28)
      ),
      { dimasz: 2.5 }
    )
    expect(xRange(lines(dim)[0])).toEqual([-1066.559, -793.691])
  })

  it('has the same angular dimension arc', () => {
    const center = point(24.132, 44.463)
    const dim = addDimension(
      new AcDb3PointAngularDimension(
        center,
        point(28.703, 44.463),
        point(28.389, 46.635),
        point(27.195, 44.949)
      ),
      { dimasz: 0.18 }
    )
    const [arc] = arcs(dim)
    const degrees = [arc.startAngle, arc.endAngle].map(
      angle => (angle * 180) / Math.PI
    )
    expect(degrees[0]).toBeCloseTo(3.33, 1)
    expect(degrees[1]).toBeCloseTo(23.7, 1)
  })
})

describe('DIMSD1 and DIMSD2', () => {
  it('suppress the arrowhead together with half of the line', () => {
    const first = aligned({ dimsd1: 1 })
    expect(xRange(lines(first)[0])).toEqual([50, 98])
    expect(arrows(first).map(arrow => arrow.position.x)).toEqual([100])

    const second = aligned({ dimsd2: 1 })
    expect(xRange(lines(second)[0])).toEqual([2, 50])
    expect(arrows(second)).toHaveLength(1)
    expect(arrows(second)[0].position.x).toBeCloseTo(0)

    const both = aligned({ dimsd1: 1, dimsd2: 1 })
    expect(arrows(both)).toHaveLength(0)
    expect(lines(both)).toHaveLength(2)
  })

  it.each([false, true])(
    'follow the first extension line of an angle (swapped: %p)',
    swapped => {
      const dim = angular(
        { dimsd1: 1, dimsah: 1, dimblk1: '_DOT', dimblk2: '_OPEN30' },
        swapped
      )
      const [arrow, ...rest] = arrows(dim)
      expect(rest).toHaveLength(0)
      expect(arrow.blockName).toBe('_OPEN30')
      // The remaining arrowhead is at the second extension line.
      expect(arrow.position.x).toBeCloseTo(swapped ? 10 : 0)
      expect(arrow.position.y).toBeCloseTo(swapped ? 0 : 10)
    }
  )
})

describe('linetype scale of dimension parts', () => {
  it.each([
    ['aligned', () => aligned({})],
    ['angular', () => angular({})]
  ])('follows the %s dimension', (_, create) => {
    const dim = create()
    dim.linetypeScale = 0.5
    expect(parts(dim).map(part => part.linetypeScale)).toEqual(
      parts(dim).map(() => 0.5)
    )

    dim.linetypeScale = 4
    dim.recomputeDimBlock()
    const block = dim.database.tables.blockTable.getAt(dim.dimBlockId!)!
    for (const part of block.newIterator()) {
      expect(part.linetypeScale).toBe(4)
    }
  })
})
