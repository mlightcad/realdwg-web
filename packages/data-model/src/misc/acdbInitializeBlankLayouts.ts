import { AcGeBox2d, AcGePoint2d, AcGePoint3d } from '@mlightcad/geometry-engine'

import type { AcDbBlockTableRecord } from '../database/AcDbBlockTableRecord.js'
import type { AcDbDatabase } from '../database/AcDbDatabase.js'
import type { AcDbEntity } from '../entity/AcDbEntity.js'
import { AcDbShape } from '../entity/AcDbShape.js'
import { AcDbViewport } from '../entity/AcDbViewport.js'
import type { AcDbLayout } from '../object/layout/AcDbLayout.js'
import {
  acdbResolveLayoutPaper,
  acdbResolveLayoutPrintableArea,
  acdbResolveLayoutSheet
} from '../object/layout/AcDbLayoutSheet.js'
import {
  AcDbPlotPaperUnits,
  AcDbPlotRotation
} from '../object/layout/AcDbPlotSettings.js'

/** Letter paper in millimetres, AutoCAD's default for imperial drawings. */
const LETTER_MM = { width: 215.9, height: 279.4, name: 'Letter' }
/** ISO A4 paper in millimetres, AutoCAD's default for metric drawings. */
const A4_MM = { width: 210, height: 297, name: 'ISO_A4' }

/**
 * Extra room around the model extents so strokes on the outermost entities
 * are not clipped by the viewport border.
 */
const FIT_MARGIN = 1.02

/** Smallest paper-space distance AutoCAD treats as a different point. */
const POINT_EPSILON = 1e-6

/**
 * Initializes the paper-space layouts that were saved without any content or
 * page setup, the way AutoCAD does the first time such a layout is activated.
 *
 * Tools that write DWG/DXF without AutoCAD often save `Layout1`/`Layout2` as
 * bare shells: no paper size, no viewport and an empty paper-space block.
 * AutoCAD completes them on first activation (default paper plus a viewport
 * showing the model), but the file never records that, so a reader that only
 * trusts the file shows a blank sheet — or no sheet at all when the limits are
 * empty too. This function performs the same completion once, right after a
 * drawing is read, so every consumer (viewer, PDF and HTML export) sees one
 * consistent layout:
 *
 * 1. The page setup gets the Model layout's paper (or Letter / ISO A4 by
 *    `MEASUREMENT`), turned to landscape, and the limits follow the sheet.
 * 2. A floating viewport fills the printable area and zooms to the model
 *    extents, when the drawing has any.
 *
 * A layout is only touched when it has no paper size **and** its paper-space
 * block has no entity at all, so layouts that someone configured or drew on
 * are never altered.
 *
 * @param database - Database that has just been read
 * @returns Number of layouts that were initialized
 */
export function acdbInitializeBlankLayouts(database: AcDbDatabase): number {
  const blockTable = database.tables.blockTable
  const layouts = [...database.objects.layout.newIterator()]
  const modelLayout = layouts.find(
    layout =>
      layout.modelType ||
      blockTable.getIdAt(layout.blockTableRecordId)?.isModelSapce
  )
  const defaultPaper = resolveDefaultPaper(database, modelLayout)

  let modelExtents: AcGeBox2d | undefined | null = null
  let count = 0
  for (const layout of layouts) {
    if (layout.modelType || acdbResolveLayoutPaper(layout)) continue
    const block = blockTable.getIdAt(layout.blockTableRecordId)
    if (!block?.isPaperSapce || !isEmptyBlock(block)) continue

    applyDefaultPaper(layout, defaultPaper)
    const sheet = acdbResolveLayoutSheet(layout)
    if (sheet) layout.limits = sheet.box

    // Measuring every model entity is only worth it when a blank layout exists.
    if (modelExtents === null) modelExtents = resolveModelExtents(database)
    const printable = acdbResolveLayoutPrintableArea(layout)
    if (modelExtents && printable) {
      block.appendEntity(createDefaultViewport(printable, modelExtents))
    }
    count++
  }
  return count
}

interface DefaultPaper {
  widthMm: number
  heightMm: number
  units: AcDbPlotPaperUnits
  margins: { left: number; right: number; top: number; bottom: number }
  name: string
}

/** Paper a blank layout falls back to: the Model layout's, else by locale. */
function resolveDefaultPaper(
  database: AcDbDatabase,
  modelLayout: AcDbLayout | undefined
): DefaultPaper {
  const modelPaper = acdbResolveLayoutPaper(modelLayout)
  if (modelLayout && modelPaper) {
    return {
      widthMm: modelPaper.widthMm,
      heightMm: modelPaper.heightMm,
      units:
        modelPaper.units === 'inch'
          ? AcDbPlotPaperUnits.kInches
          : AcDbPlotPaperUnits.kMillimeters,
      margins: { ...modelLayout.plotPaperMargins },
      name: modelLayout.canonicalMediaName
    }
  }
  // MEASUREMENT: 0 = English, 1 = metric.
  const imperial = database.measurement === 0
  const paper = imperial ? LETTER_MM : A4_MM
  return {
    widthMm: paper.width,
    heightMm: paper.height,
    units: imperial
      ? AcDbPlotPaperUnits.kInches
      : AcDbPlotPaperUnits.kMillimeters,
    margins: { left: 0, right: 0, top: 0, bottom: 0 },
    name: paper.name
  }
}

function applyDefaultPaper(layout: AcDbLayout, paper: DefaultPaper) {
  layout.plotPaperSize = new AcGePoint2d(paper.widthMm, paper.heightMm)
  layout.plotPaperMargins = { ...paper.margins }
  layout.plotPaperUnits = paper.units
  layout.canonicalMediaName = paper.name
  // Sheets are drawn landscape; portrait paper is turned a quarter.
  layout.plotRotation =
    paper.heightMm > paper.widthMm
      ? AcDbPlotRotation.k90degrees
      : AcDbPlotRotation.k0degrees
}

function isEmptyBlock(block: AcDbBlockTableRecord) {
  return block.newIterator().count === 0
}

/**
 * Extents of the Model layout: what the entities actually cover, else the
 * saved EXTMIN/EXTMAX, else `undefined` for an empty drawing.
 *
 * Entities come first because EXTMIN/EXTMAX is often stale after a tool edited
 * the drawing, and AutoCAD zooms its default viewport to the real extents.
 *
 * A SHAPE stores only an insertion point and size. When its SHX definition is
 * missing, AutoCAD does not regenerate the glyph and leaves it out of the
 * drawing extents. {@link AcDbShape.geometricExtents} still returns a size box
 * around the insertion point, which can sit far from the rest of the drawing
 * and pull the default viewport sideways. Such a placeholder is ignored when
 * it lies completely outside the saved extents.
 */
function resolveModelExtents(database: AcDbDatabase): AcGeBox2d | undefined {
  const saved = usableOrUndefined(database.extents)
  const box = new AcGeBox2d()
  for (const entity of database.tables.blockTable.modelSpace.newIterator()) {
    try {
      const extents = entity.geometricExtents
      if (!extents || extents.isEmpty()) continue
      if (saved && isUnresolvedShapeOutside(entity, extents, saved)) continue
      box.expandByPoint(extents.min)
      box.expandByPoint(extents.max)
    } catch {
      // An entity that cannot measure itself must not hide the rest.
    }
  }
  return isUsable(box) ? box : saved
}

/**
 * True when `entity` is a shape whose placeholder bounds miss the saved
 * drawing extents entirely, the way an unloaded SHX glyph does.
 */
function isUnresolvedShapeOutside(
  entity: AcDbEntity,
  extents: { min: { x: number; y: number }; max: { x: number; y: number } },
  saved: AcGeBox2d
) {
  if (!(entity instanceof AcDbShape)) return false
  return (
    extents.max.x < saved.min.x ||
    extents.min.x > saved.max.x ||
    extents.max.y < saved.min.y ||
    extents.min.y > saved.max.y
  )
}

function usableOrUndefined(extents: {
  min: { x: number; y: number }
  max: { x: number; y: number }
}): AcGeBox2d | undefined {
  const box = new AcGeBox2d(
    new AcGePoint2d(extents.min.x, extents.min.y),
    new AcGePoint2d(extents.max.x, extents.max.y)
  )
  return isUsable(box) ? box : undefined
}

function isUsable(box: AcGeBox2d) {
  const { min, max } = box
  return (
    [min.x, min.y, max.x, max.y].every(Number.isFinite) &&
    max.x >= min.x &&
    max.y >= min.y
  )
}

/** One floating viewport filling `printable` and zoomed to `extents`. */
function createDefaultViewport(printable: AcGeBox2d, extents: AcGeBox2d) {
  const width = printable.max.x - printable.min.x
  const height = printable.max.y - printable.min.y
  const modelWidth = extents.max.x - extents.min.x
  const modelHeight = extents.max.y - extents.min.y

  // View height that makes both model dimensions fit the viewport's aspect.
  const fitHeight = Math.max(modelHeight, (modelWidth * height) / width)

  const viewport = new AcDbViewport()
  // Number 1 is AutoCAD's overall paper viewport, which shows no model.
  viewport.number = 2
  viewport.centerPoint = new AcGePoint3d(
    (printable.min.x + printable.max.x) / 2,
    (printable.min.y + printable.max.y) / 2,
    0
  )
  viewport.width = width
  viewport.height = height
  viewport.viewCenter = new AcGePoint3d(
    (extents.min.x + extents.max.x) / 2,
    (extents.min.y + extents.max.y) / 2,
    0
  )
  viewport.viewHeight = fitHeight > 0 ? fitHeight * FIT_MARGIN : height

  // A view centred exactly on the viewport reads as the overall viewport.
  if (
    Math.abs(viewport.centerPoint.x - viewport.viewCenter.x) < POINT_EPSILON &&
    Math.abs(viewport.centerPoint.y - viewport.viewCenter.y) < POINT_EPSILON
  ) {
    viewport.viewCenter.x += 10 * POINT_EPSILON
  }
  return viewport
}
