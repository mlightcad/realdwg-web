const EPS = 1e-6

/**
 * Structural fields used to recognize AutoCAD's internal default paper-space
 * viewport (`*Paper_Space`). Matches the fingerprints used by
 * `AcTrViewportView.isDefaultPaperSpaceViewport` / PDF export.
 *
 * Runtime viewport `number` (CVPORT) is **not** a reliable signal: it is not
 * stored in modern DWG files, LibreDWG reassigns it by handle order, and
 * `@mlightcad/dwg-converter` currently leaves it at `0` for R2000+ entities.
 */
export interface AcDbDefaultPaperSpaceViewportLike {
  centerPoint: { x: number; y: number }
  viewCenter: { x: number; y: number }
  width?: number
  height?: number
  viewHeight?: number
  viewTarget?: { x: number; y: number }
}

/**
 * Returns `true` when the viewport is AutoCAD's internal default paper-space
 * viewport, which must not draw a border or show model content.
 *
 * Fingerprints (see three-renderer docs for the full history):
 * 1. Looks at itself: `centerPoint == viewCenter` (template default).
 * 2. Panned/zoomed paper default: centers stay near the paper rectangle at a
 *    paper-like scale with a zero `viewTarget`.
 * 3. Broken converter default: paper `centerPoint` at origin with 1:1
 *    `viewHeight == height` and a zero `viewTarget`.
 */
export function acdbIsDefaultPaperSpaceViewport(
  viewport: AcDbDefaultPaperSpaceViewportLike
): boolean {
  const looksAtItself =
    Math.abs(viewport.centerPoint.x - viewport.viewCenter.x) < EPS &&
    Math.abs(viewport.centerPoint.y - viewport.viewCenter.y) < EPS
  if (looksAtItself) return true

  if (acdbIsPannedPaperSpaceDefault(viewport)) return true

  const centerAtOrigin =
    Math.abs(viewport.centerPoint.x) < EPS &&
    Math.abs(viewport.centerPoint.y) < EPS
  if (!centerAtOrigin) return false

  const height = viewport.height
  const viewHeight = viewport.viewHeight
  if (
    height == null ||
    viewHeight == null ||
    !Number.isFinite(height) ||
    !Number.isFinite(viewHeight) ||
    Math.abs(viewHeight - height) >= EPS
  ) {
    return false
  }

  const target = viewport.viewTarget
  if (!target) return true
  return Math.abs(target.x) < EPS && Math.abs(target.y) < EPS
}

function acdbIsPannedPaperSpaceDefault(
  viewport: AcDbDefaultPaperSpaceViewportLike
): boolean {
  const width = viewport.width
  const height = viewport.height
  const viewHeight = viewport.viewHeight
  if (
    width == null ||
    height == null ||
    viewHeight == null ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(viewHeight) ||
    width <= EPS ||
    height <= EPS ||
    viewHeight <= EPS
  ) {
    return false
  }

  const target = viewport.viewTarget
  if (target && (Math.abs(target.x) >= EPS || Math.abs(target.y) >= EPS)) {
    return false
  }

  const scale = viewHeight / height
  if (scale < 0.1 || scale > 5) return false

  const dx = Math.abs(viewport.centerPoint.x - viewport.viewCenter.x)
  const dy = Math.abs(viewport.centerPoint.y - viewport.viewCenter.y)
  // viewCenter still inside the paper viewport rectangle. At ~1:1 keep the
  // tight 0.25 window so a real model viewport whose viewCenter merely lands
  // inside the paper box is not swept in (r14-frozen Layout1, dxRel≈0.37).
  // When the paper view is also zoomed, allow a wider window so a default
  // panned toward a title-block stamp still matches (问题二 A0, dyRel≈0.266).
  const nearUnity = scale >= 0.9 && scale <= 1.1
  const rel = nearUnity ? 0.25 : 0.5
  return dx < width * rel && dy < height * rel
}
