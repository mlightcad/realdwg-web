import { AcGeBox2d, AcGePoint2d } from '@mlightcad/geometry-engine'

import type { AcDbLayout } from './AcDbLayout.js'
import { AcDbPlotPaperUnits, AcDbPlotRotation } from './AcDbPlotSettings.js'

/** Physical paper described by a layout page setup. */
export interface AcDbLayoutPaper {
  /** Paper width in millimetres (DXF 44), before plot rotation. */
  widthMm: number
  /** Paper height in millimetres (DXF 45), before plot rotation. */
  heightMm: number
  /**
   * Unit of one paper-space drawing unit at 1:1. Pixel page setups are reported
   * as `'mm'`, so their size is used without conversion.
   */
  units: 'inch' | 'mm'
  /** Plot rotation in degrees. */
  rotation: 0 | 90 | 180 | 270
}

/** Paper-space sheet resolved by {@link acdbResolveLayoutSheet}. */
export interface AcDbLayoutSheet {
  /** Sheet rectangle in paper-space drawing units. */
  box: AcGeBox2d
  /** `undefined` when only the layout limits describe the sheet. */
  paper?: AcDbLayoutPaper
}

/**
 * Reads the physical paper from a layout page setup.
 *
 * Works for Model layouts too, because Fit-to-paper plots use their paper.
 *
 * @param layout - Layout to read
 * @returns The paper, or `undefined` when the page setup has no usable size
 */
export function acdbResolveLayoutPaper(
  layout: AcDbLayout | undefined | null
): AcDbLayoutPaper | undefined {
  const widthMm = layout?.plotPaperSize?.x ?? 0
  const heightMm = layout?.plotPaperSize?.y ?? 0
  if (!layout || !isPositiveFinite(widthMm) || !isPositiveFinite(heightMm)) {
    return undefined
  }
  return {
    widthMm,
    heightMm,
    units: layout.plotPaperUnits === AcDbPlotPaperUnits.kInches ? 'inch' : 'mm',
    rotation: plotRotationDegrees(layout.plotRotation)
  }
}

/**
 * Resolves the sheet rectangle of a paper-space layout.
 *
 * This is the single source of truth for on-screen paper background and plot
 * output, so both always show the same area:
 *
 * 1. LIMMIN/LIMMAX when they match the page-setup paper. They carry the sheet
 *    origin, which is often offset by the printable margins.
 * 2. The page-setup paper placed at (0,0). Other limits are ignored, even when
 *    they are a multiple of the paper: AutoCAD still shows a 297 x 210 sheet for
 *    an A4 page setup with 2970 x 2100 limits.
 * 3. LIMMIN/LIMMAX alone when the page setup has no paper size.
 *
 * Plot Area (Extents / Display / ...) does not affect the sheet.
 *
 * @param layout - Layout to resolve
 * @returns The sheet, or `undefined` for Model layouts and unusable setups
 */
export function acdbResolveLayoutSheet(
  layout: AcDbLayout | undefined | null
): AcDbLayoutSheet | undefined {
  if (!layout || layout.modelType) return undefined

  const limits = finiteBox(layout.limits)
  const paper = acdbResolveLayoutPaper(layout)
  if (!paper) return limits ? { box: limits } : undefined

  const size = paperSizeInDrawingUnits(paper)
  if (limits) {
    const width = limits.max.x - limits.min.x
    const height = limits.max.y - limits.min.y
    const tolerance = paper.units === 'inch' ? 0.08 : 2
    if (
      Math.abs(width - size.width) <= tolerance &&
      Math.abs(height - size.height) <= tolerance
    ) {
      return { box: limits, paper }
    }
  }

  return {
    box: new AcGeBox2d(
      new AcGePoint2d(0, 0),
      new AcGePoint2d(size.width, size.height)
    ),
    paper
  }
}

/** Paper size along layout X/Y; 90 and 270 degree rotation swap the edges. */
function paperSizeInDrawingUnits(paper: AcDbLayoutPaper) {
  const toDrawing = paper.units === 'inch' ? 1 / 25.4 : 1
  const width = paper.widthMm * toDrawing
  const height = paper.heightMm * toDrawing
  return paper.rotation === 90 || paper.rotation === 270
    ? { width: height, height: width }
    : { width, height }
}

function isPositiveFinite(value: number) {
  return Number.isFinite(value) && value > 0
}

/** Copies a box to 2D, rejecting empty, inverted and non-finite ones. */
function finiteBox(
  box:
    | { min: { x: number; y: number }; max: { x: number; y: number } }
    | undefined
): AcGeBox2d | undefined {
  if (!box) return undefined
  const { min, max } = box
  if (![min.x, min.y, max.x, max.y].every(Number.isFinite)) return undefined
  if (!(max.x > min.x) || !(max.y > min.y)) return undefined
  return new AcGeBox2d(
    new AcGePoint2d(min.x, min.y),
    new AcGePoint2d(max.x, max.y)
  )
}

function plotRotationDegrees(
  rotation: AcDbPlotRotation | undefined
): 0 | 90 | 180 | 270 {
  switch (rotation) {
    case AcDbPlotRotation.k90degrees:
      return 90
    case AcDbPlotRotation.k180degrees:
      return 180
    case AcDbPlotRotation.k270degrees:
      return 270
    default:
      return 0
  }
}
