import {
  AcGeBox2d,
  AcGeBox3d,
  AcGePoint2d,
  AcGePoint3d
} from '@mlightcad/geometry-engine'

import {
  AcDbLayout,
  AcDbPlotPaperUnits,
  AcDbPlotRotation,
  AcDbPlotType,
  acdbResolveLayoutPaper,
  acdbResolveLayoutSheet
} from '../src/object/layout'

type Rect = [number, number, number, number]

function a4Layout(
  options: { limits?: Rect; extents?: Rect; plotType?: AcDbPlotType } = {}
) {
  const layout = new AcDbLayout()
  layout.plotPaperSize = new AcGePoint2d(297, 210)
  layout.plotPaperUnits = AcDbPlotPaperUnits.kMillimeters
  layout.plotType = options.plotType ?? AcDbPlotType.kExtents
  if (options.limits) {
    const [x0, y0, x1, y1] = options.limits
    layout.limits = new AcGeBox2d(
      new AcGePoint2d(x0, y0),
      new AcGePoint2d(x1, y1)
    )
  }
  if (options.extents) {
    const [x0, y0, x1, y1] = options.extents
    layout.extents = new AcGeBox3d(
      new AcGePoint3d(x0, y0, 0),
      new AcGePoint3d(x1, y1, 0)
    )
  }
  return layout
}

function rect(layout: AcDbLayout): Rect | undefined {
  const box = acdbResolveLayoutSheet(layout)?.box
  return box && [box.min.x, box.min.y, box.max.x, box.max.y]
}

describe('acdbResolveLayoutSheet', () => {
  it('uses matching limits, including their offset', () => {
    const layout = a4Layout({ limits: [-7.5, -20, 289.5, 190] })
    expect(rect(layout)).toEqual([-7.5, -20, 289.5, 190])
  })

  it.each([AcDbPlotType.kExtents, AcDbPlotType.kLayout])(
    'keeps the paper when limits are a multiple of it (plot type %s)',
    plotType => {
      // AutoCAD shows the A4 sheet in the lower-left corner of the frame.
      expect(
        rect(
          a4Layout({
            plotType,
            limits: [0, 0, 2970, 2100],
            extents: [0, 0, 2970, 2100]
          })
        )
      ).toEqual([0, 0, 297, 210])
    }
  )

  it('ignores template limits with another aspect ratio', () => {
    expect(
      rect(a4Layout({ limits: [0, 0, 12, 9], extents: [0, 0, 2970, 2100] }))
    ).toEqual([0, 0, 297, 210])
  })

  it('converts inch paper and swaps edges for 90 degree rotation', () => {
    const layout = a4Layout()
    layout.plotPaperSize = new AcGePoint2d(215.9, 279.4)
    layout.plotPaperUnits = AcDbPlotPaperUnits.kInches
    layout.plotRotation = AcDbPlotRotation.k90degrees
    const box = acdbResolveLayoutSheet(layout)!.box
    expect(box.max.x).toBeCloseTo(11, 9)
    expect(box.max.y).toBeCloseTo(8.5, 9)
  })

  it('falls back to limits when the page setup has no paper', () => {
    const layout = a4Layout({ limits: [-10, -5, 200, 280] })
    layout.plotPaperSize = new AcGePoint2d(0, 0)
    expect(rect(layout)).toEqual([-10, -5, 200, 280])
    expect(acdbResolveLayoutSheet(layout)!.paper).toBeUndefined()
  })

  it.each([NaN, Infinity, -297])('rejects unusable paper width %s', width => {
    const layout = a4Layout({ limits: [0, 0, 200, 280] })
    layout.plotPaperSize = new AcGePoint2d(width, 210)
    expect(acdbResolveLayoutPaper(layout)).toBeUndefined()
    expect(rect(layout)).toEqual([0, 0, 200, 280])
  })

  it('has no sheet for Model layouts, which still expose their paper', () => {
    const layout = a4Layout({ limits: [0, 0, 297, 210] })
    layout.modelType = true
    expect(acdbResolveLayoutSheet(layout)).toBeUndefined()
    expect(acdbResolveLayoutPaper(layout)).toMatchObject({ widthMm: 297 })
  })
})
