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
  acdbResolveLayoutPrintableArea,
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

  it('offsets the paper by its margins when limits are stale', () => {
    const layout = a4Layout({ limits: [0, 0, 12, 9] })
    layout.plotPaperMargins = { left: 7.5, bottom: 20, right: 8, top: 21 }
    expect(rect(layout)).toEqual([-7.5, -20, 289.5, 190])
  })

  it.each<[AcDbPlotRotation, Rect]>([
    [AcDbPlotRotation.k0degrees, [-6, -22, 291, 188]],
    [AcDbPlotRotation.k90degrees, [-6, -6, 204, 291]],
    [AcDbPlotRotation.k180degrees, [-8, -6, 289, 204]],
    [AcDbPlotRotation.k270degrees, [-22, -8, 188, 289]]
  ])('turns margins and plot offset with rotation %s', (rotation, expected) => {
    const layout = a4Layout()
    layout.plotRotation = rotation
    layout.plotPaperMargins = { left: 7, bottom: 20, right: 9, top: 4 }
    layout.plotOrigin = new AcGePoint2d(-1, 2)
    expect(rect(layout)).toEqual(expected)
  })

  it.each<[AcDbPlotRotation, Rect]>([
    [AcDbPlotRotation.k0degrees, [1, -2, 282, 184]],
    [AcDbPlotRotation.k90degrees, [-2, 1, 184, 282]],
    [AcDbPlotRotation.k180degrees, [1, -2, 282, 184]],
    [AcDbPlotRotation.k270degrees, [-2, 1, 184, 282]]
  ])(
    'insets the printable area by the margins turned with rotation %s',
    (rotation, expected) => {
      const layout = a4Layout()
      layout.plotRotation = rotation
      layout.plotPaperMargins = { left: 7, bottom: 20, right: 9, top: 4 }
      layout.plotOrigin = new AcGePoint2d(-1, 2)
      const area = acdbResolveLayoutPrintableArea(layout)!
      expect([area.min.x, area.min.y, area.max.x, area.max.y]).toEqual(expected)
    }
  )

  it('has no margins to remove when only the limits describe the sheet', () => {
    const layout = a4Layout({ limits: [-10, -5, 200, 280] })
    layout.plotPaperSize = new AcGePoint2d(0, 0)
    layout.plotPaperMargins = { left: 7, bottom: 20, right: 9, top: 4 }
    const area = acdbResolveLayoutPrintableArea(layout)!
    expect([area.min.x, area.min.y, area.max.x, area.max.y]).toEqual([
      -10, -5, 200, 280
    ])
  })

  it('has no printable area for Model layouts or margins that cover the paper', () => {
    const layout = a4Layout()
    layout.plotPaperMargins = { left: 150, bottom: 0, right: 150, top: 0 }
    expect(acdbResolveLayoutPrintableArea(layout)).toBeUndefined()
    layout.modelType = true
    expect(acdbResolveLayoutPrintableArea(layout)).toBeUndefined()
  })

  it('ignores an unusable plot scale', () => {
    const layout = a4Layout()
    layout.customPrintScale = { numerator: 0, denominator: 1 }
    expect(acdbResolveLayoutSheet(layout)!.scale).toBe(1)
    expect(rect(layout)).toEqual([0, 0, 297, 210])
  })

  it('has no sheet for Model layouts, which still expose their paper', () => {
    const layout = a4Layout({ limits: [0, 0, 297, 210] })
    layout.modelType = true
    expect(acdbResolveLayoutSheet(layout)).toBeUndefined()
    expect(acdbResolveLayoutPaper(layout)).toMatchObject({ widthMm: 297 })
  })
})

/**
 * Page setups and the LIMMIN/LIMMAX saved with them in real drawings. Limits
 * are cleared before resolving, so the page setup alone must reproduce them.
 */
describe('acdbResolveLayoutSheet matches limits saved in drawings', () => {
  const inch = AcDbPlotPaperUnits.kInches
  const mm = AcDbPlotPaperUnits.kMillimeters
  const r0 = AcDbPlotRotation.k0degrees
  const r90 = AcDbPlotRotation.k90degrees

  it.each([
    {
      name: 'asymmetric margins, 90 degrees',
      size: [209.973327637, 296.968322754],
      margins: [4.815416336, 4.815429688, 4.815414429, 4.773071289],
      units: mm,
      rotation: r90,
      limits: [-4.773071289, -4.815416336, 292.195251465, 205.157911301]
    },
    {
      name: 'plot offset, 0 degrees',
      size: [863.599975586, 558.799987793],
      margins: [6.349999905, 19.049999237, 6.349975586, 19.049987793],
      units: inch,
      rotation: r0,
      origin: [0, -12.699999332],
      limits: [-0.249999996, -0.249999996, 33.749999043, 21.749999523]
    },
    {
      name: 'plot offset, 90 degrees',
      size: [215.899993896, 279.399993896],
      margins: [6.349999905, 19.049999237, 6.350006104, 19.049987793],
      units: inch,
      rotation: r90,
      origin: [0, -12.699999332],
      limits: [-0.249999546, -0.249999996, 10.750000214, 8.249999763]
    },
    {
      name: 'paper image origin',
      size: [215.899993896, 279.399993896],
      margins: [5.793749809, 17.793750763, 5.793746948, 17.793762207],
      units: inch,
      rotation: r90,
      image: [-46.266077193, -24.142740196],
      limits: [1.120957283, 0.722401196, 12.120957043, 9.222400956]
    },
    {
      name: 'plot offset and paper image origin',
      size: [609.599975586, 914.400024414],
      margins: [6.4, 19.1, 6.4, 19.1],
      units: inch,
      rotation: r90,
      origin: [6.35, 0],
      image: [0.009301048, 0.006975786],
      limits: [-0.752334687, -0.502243141, 35.247666274, 23.497755898]
    },
    {
      // About zero from the paper edge, still stored from the printable area.
      name: 'plot offset set relative to the paper edge',
      size: [840.994018555, 1189.016357422],
      margins: [3.174999952, 3.174999952, 3.174987793, 3.175048828],
      units: mm,
      rotation: r90,
      origin: [-3.179173761, -3.168034556],
      image: [-1104.773747504, 367.51913783],
      limits: [1104.766696635, -367.514933385, 2293.783054057, 473.47908517]
    },
    {
      name: 'plot scale 1:1.0086',
      size: [594.063659668, 841.036315918],
      margins: [3.174999952, 3.174999952, 3.174987793, 3.174987793],
      units: mm,
      rotation: r90,
      origin: [0, 1.095371351],
      image: [-29.37867035, -33.775267926],
      denominator: 1.008568675,
      limits: [25.071719885, 30.57306243, 873.314602909, 629.727060704]
    }
  ])('$name', sample => {
    const layout = new AcDbLayout()
    const [left, bottom, right, top] = sample.margins
    layout.plotPaperSize = new AcGePoint2d(sample.size[0], sample.size[1])
    layout.plotPaperMargins = { left, bottom, right, top }
    layout.plotPaperUnits = sample.units
    layout.plotRotation = sample.rotation
    layout.plotOrigin = new AcGePoint2d(
      sample.origin?.[0] ?? 0,
      sample.origin?.[1] ?? 0
    )
    layout.paperImageOrigin = new AcGePoint2d(
      sample.image?.[0] ?? 0,
      sample.image?.[1] ?? 0
    )
    layout.customPrintScale = {
      numerator: 1,
      denominator: sample.denominator ?? 1
    }
    const actual = rect(layout)!
    expect(acdbResolveLayoutSheet(layout)!.scale).toBe(sample.denominator ?? 1)
    sample.limits.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 4))
  })
})
