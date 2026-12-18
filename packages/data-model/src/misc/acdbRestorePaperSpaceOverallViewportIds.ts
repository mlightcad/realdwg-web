import { AcDbBlockTableRecord } from '../database/AcDbBlockTableRecord.js'
import { AcDbViewport } from '../entity/AcDbViewport.js'

const EPS = 1e-6

/**
 * Restores AutoCAD's per-layout overall viewport ID (`number === 1`).
 *
 * LibreDWG often reassigns VIEWPORT IDs globally by handle order, so a second
 * layout's system viewport may land on 3+ instead of 1 — or a content viewport
 * may steal ID 1. AutoCAD always uses ID 1 for the overall / system paper
 * viewport and 2+ for floating viewports. Restoring that keeps
 * {@link acdbIsDefaultPaperSpaceViewport} AutoCAD-aligned without geometric
 * near-1:1 heuristics.
 *
 * Picks a canonical overall in order: looks-at-itself, broken-origin 1:1 at
 * paper origin, then largest paper rectangle (`width * height`, min positive
 * ID as tie-break). Min-ID alone is unsafe when a content VP stole ID 1 and
 * the real overall is panned (`centerPoint !== viewCenter`). Renumbers others
 * to `2..n`. No-op when the block is not paper space, has no viewports, or is
 * already canonical for the selected overall.
 */
export function acdbRestorePaperSpaceOverallViewportIds(
  block: AcDbBlockTableRecord
): void {
  if (!block.isPaperSapce) return

  const viewports: AcDbViewport[] = []
  for (const entity of block.newIterator()) {
    if (entity instanceof AcDbViewport) viewports.push(entity)
  }
  if (viewports.length === 0) return

  const looksAtItself = (vp: AcDbViewport) =>
    Math.abs(vp.centerPoint.x - vp.viewCenter.x) < EPS &&
    Math.abs(vp.centerPoint.y - vp.viewCenter.y) < EPS

  const isBrokenOriginOverall = (vp: AcDbViewport) => {
    const centerAtOrigin =
      Math.abs(vp.centerPoint.x) < EPS && Math.abs(vp.centerPoint.y) < EPS
    if (!centerAtOrigin) return false
    const height = vp.height
    const viewHeight = vp.viewHeight
    if (
      !Number.isFinite(height) ||
      !Number.isFinite(viewHeight) ||
      Math.abs(viewHeight - height) >= EPS
    ) {
      return false
    }
    // Match acdbIsDefaultPaperSpaceViewport: missing target counts as origin.
    const target = vp.viewTarget
    if (!target) return true
    return Math.abs(target.x) < EPS && Math.abs(target.y) < EPS
  }

  const positiveNumber = (n: number) =>
    n > 0 ? n : Number.MAX_SAFE_INTEGER

  const paperArea = (vp: AcDbViewport) => {
    const width = vp.width
    const height = vp.height
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      return 0
    }
    return width * height
  }

  // Prefer sheet-sized overall over a stolen low ID on a floating content VP.
  const byLargestPaperArea = (best: AcDbViewport, vp: AcDbViewport) => {
    const areaDiff = paperArea(vp) - paperArea(best)
    if (areaDiff > EPS) return vp
    if (areaDiff < -EPS) return best
    return positiveNumber(vp.number) < positiveNumber(best.number) ? vp : best
  }

  const overall =
    viewports.find(looksAtItself) ??
    viewports.find(isBrokenOriginOverall) ??
    viewports.reduce(byLargestPaperArea)

  const others = viewports
    .filter(vp => vp !== overall)
    .sort((a, b) => positiveNumber(a.number) - positiveNumber(b.number))

  const alreadyCanonical =
    overall.number === 1 && others.every((vp, i) => vp.number === i + 2)
  if (alreadyCanonical) return

  overall.number = 1
  let next = 2
  for (const vp of others) {
    vp.number = next++
  }
}
