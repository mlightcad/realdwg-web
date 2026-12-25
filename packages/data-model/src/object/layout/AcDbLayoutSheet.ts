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
  /**
   * Plot scale in drawing units per paper unit, already applied to {@link box}.
   * Plot output divides by it to fit the sheet on the paper.
   */
  scale: number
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
 * 1. LIMMIN/LIMMAX when their size matches the page-setup paper. AutoCAD saves
 *    the sheet rectangle there.
 * 2. The rectangle AutoCAD derives from the page setup, when the limits are
 *    stale or were never initialized. See {@link pageSetupBox}.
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
  if (!paper) return limits ? { box: limits, scale: 1 } : undefined

  const scale = plotScale(layout)
  const box = pageSetupBox(layout, paper, scale)
  if (limits) {
    const tolerance = (paper.units === 'inch' ? 0.08 : 2) * scale
    const widthDiff = limits.max.x - limits.min.x - (box.max.x - box.min.x)
    const heightDiff = limits.max.y - limits.min.y - (box.max.y - box.min.y)
    if (Math.abs(widthDiff) <= tolerance && Math.abs(heightDiff) <= tolerance) {
      return { box: limits, scale, paper }
    }
  }
  return { box, scale, paper }
}

/**
 * Resolves the printable area of a paper-space layout: the sheet from
 * {@link acdbResolveLayoutSheet} minus the page-setup margins.
 *
 * This is the rectangle AutoCAD draws as the “plot area” on a layout and the
 * one a default viewport should fill.
 *
 * @param layout - Layout to resolve
 * @returns The printable rectangle in paper-space drawing units, or
 * `undefined` for Model layouts, unusable setups and margins that leave no
 * printable area
 */
export function acdbResolveLayoutPrintableArea(
  layout: AcDbLayout | undefined | null
): AcGeBox2d | undefined {
  const sheet = layout && acdbResolveLayoutSheet(layout)
  if (!layout || !sheet) return undefined

  // Margins are stored in millimetres for the unrotated paper; a sheet without
  // a page-setup paper (limits only) has no margins to remove.
  const toDrawing = sheet.paper?.units === 'inch' ? 1 / 25.4 : 1
  const margins = sheet.paper
    ? rotatedMargins(layout, sheet.paper.rotation)
    : { left: 0, bottom: 0, right: 0, top: 0 }
  const factor = sheet.scale * toDrawing
  const min = new AcGePoint2d(
    sheet.box.min.x + margins.left * factor,
    sheet.box.min.y + margins.bottom * factor
  )
  const max = new AcGePoint2d(
    sheet.box.max.x - margins.right * factor,
    sheet.box.max.y - margins.top * factor
  )
  return max.x > min.x && max.y > min.y ? new AcGeBox2d(min, max) : undefined
}

/**
 * Page-setup margins on the four sides of the sheet as it appears in the
 * layout. Margins are stored for the unrotated paper and turn counterclockwise
 * with it.
 */
function rotatedMargins(layout: AcDbLayout, rotation: 0 | 90 | 180 | 270) {
  const margins = layout.plotPaperMargins
  const left = finiteOrZero(margins?.left)
  const bottom = finiteOrZero(margins?.bottom)
  const right = finiteOrZero(margins?.right)
  const top = finiteOrZero(margins?.top)
  return {
    0: { left, bottom, right, top },
    90: { left: top, bottom: left, right: bottom, top: right },
    180: { left: right, bottom: top, right: left, top: bottom },
    270: { left: bottom, bottom: right, right: top, top: left }
  }[rotation]
}

/**
 * Computes the sheet rectangle the way AutoCAD fills LIMMIN/LIMMAX.
 *
 * Paper-space (0,0) is the lower-left corner of the printable area moved by the
 * plot offset, so the paper corner lies at minus (margin + offset). Margins and
 * offset are stored for the unrotated paper and turn counterclockwise with it:
 * at 90 degrees the top margin is on the left and the left margin at the bottom.
 * The plot scale enlarges the sheet, and the paper image origin (DXF 148/149),
 * which is already in layout axes, is subtracted unscaled.
 *
 * PLOTOFFSET is deliberately not read here. It only changes the reference of the
 * offset values a page setup shows; the stored plot origin is always relative to
 * the printable area.
 */
function pageSetupBox(
  layout: AcDbLayout,
  paper: AcDbLayoutPaper,
  scale: number
): AcGeBox2d {
  const { rotation, widthMm, heightMm } = paper
  const { left: marginX, bottom: marginY } = rotatedMargins(layout, rotation)

  const turned = rotation === 90 || rotation === 270
  const originX = finiteOrZero(layout.plotOrigin?.x)
  const originY = finiteOrZero(layout.plotOrigin?.y)
  const offsetX = turned ? originY : originX
  const offsetY = turned ? originX : originY

  const toDrawing = paper.units === 'inch' ? 1 / 25.4 : 1
  const imageX = finiteOrZero(layout.paperImageOrigin?.x)
  const imageY = finiteOrZero(layout.paperImageOrigin?.y)
  const minX = (0 - (marginX + offsetX) * scale - imageX) * toDrawing
  const minY = (0 - (marginY + offsetY) * scale - imageY) * toDrawing
  const width = (turned ? heightMm : widthMm) * scale * toDrawing
  const height = (turned ? widthMm : heightMm) * scale * toDrawing
  return new AcGeBox2d(
    new AcGePoint2d(minX, minY),
    new AcGePoint2d(minX + width, minY + height)
  )
}

/** Drawing units per paper unit; 1 when the stored scale is unusable. */
function plotScale(layout: AcDbLayout) {
  const scale = layout.customPrintScale
  const value = scale ? scale.denominator / scale.numerator : 1
  return isPositiveFinite(value) ? value : 1
}

function finiteOrZero(value: number | undefined) {
  return value !== undefined && Number.isFinite(value) ? value : 0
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
