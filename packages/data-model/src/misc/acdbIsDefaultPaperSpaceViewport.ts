const EPS = 1e-6

/**
 * Structural fields used to recognize AutoCAD's internal overall paper-space
 * viewport (`*Paper_Space` system viewport). Matches AutoCAD's own rule:
 * DXF group 69 / viewport ID is always `1` for that viewport (user floating
 * viewports are `2+`).
 *
 * Runtime CVPORT can change while editing and is not always persisted, and
 * LibreDWG may reassign IDs by handle order across layouts. Converters should
 * restore per-layout ID `1` when needed; `looksAtItself` and the broken-origin
 * repair remain fallbacks when `number` is missing or wrong.
 *
 * Do **not** use geometric near-1:1 / "panned paper window" heuristics — AutoCAD
 * does not identify the overall viewport that way, and sheet-sized model
 * viewports (e.g. lineweights.dwg Letter Size) collide with those fingerprints.
 */
export interface AcDbDefaultPaperSpaceViewportLike {
  /** Viewport ID (DXF group 69). Overall / system paper viewport is always 1. */
  number?: number
  centerPoint: { x: number; y: number }
  viewCenter: { x: number; y: number }
  width?: number
  height?: number
  viewHeight?: number
  viewTarget?: { x: number; y: number }
}

/**
 * Returns `true` when the viewport is AutoCAD's internal overall paper-space
 * viewport, which must not draw a border or show model content.
 *
 * Signals (AutoCAD-aligned, in order):
 * 1. `number === 1` — DXF group 69 for the system / overall viewport.
 * 2. Else looks at itself: `centerPoint == viewCenter` (unpanned overall).
 * 3. Else broken converter default: paper `centerPoint` at origin with 1:1
 *    `viewHeight == height` and a zero `viewTarget`.
 */
export function acdbIsDefaultPaperSpaceViewport(
  viewport: AcDbDefaultPaperSpaceViewportLike
): boolean {
  // AutoCAD: overall paper viewport ID is always 1.
  if (viewport.number === 1) return true

  const looksAtItself =
    Math.abs(viewport.centerPoint.x - viewport.viewCenter.x) < EPS &&
    Math.abs(viewport.centerPoint.y - viewport.viewCenter.y) < EPS
  if (looksAtItself) return true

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
