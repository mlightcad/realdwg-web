import { AcGePoint3dLike, AcGeVector3dLike } from '@mlightcad/geometry-engine'

export enum AcGiMTextFlowDirection {
  LEFT_TO_RIGHT = 1,
  RIGHT_TO_LEFT = 2,
  TOP_TO_BOTTOM = 3,
  BOTTOM_TO_TOP = 4,
  BY_STYLE = 5
}

/**
 * Anchor position used to align rendered MText/Text relative to its
 * insertion point.
 *
 * Values 1-9 mirror the DXF MText attachment point (group code 71), the
 * only values DXF MTEXT actually stores. Values 10-24 mirror the remaining
 * members of ObjectARX `AcDbMText::AttachmentPoint`; the SDK header marks
 * them "reserved for future use", but their numbering is the natural slot
 * space for the legacy TEXT/ATTRIB justification codes (DXF groups 72/73),
 * which a 3x3 attachment grid cannot express:
 *
 * - 10-12: baseline x left/center/right (72 = 0/1/2, 73 = 0)
 * - 13-16: `Aligned` (72 = 3) x baseline/bottom/middle/top
 * - 17-20: `Fit` (72 = 5) x baseline/bottom/middle/top
 * - 21-24: `Middle` (72 = 4) x baseline/bottom/middle/top
 *
 * `BaselineMid` (21) is therefore DXF 72 = 4 (Middle); AutoCAD ignores
 * group 73 in that mode. Unlike `MiddleCenter` (5), which centres
 * vertically on half the text height, TEXT Middle centres on the midpoint
 * of the AutoCAD justification box, including descenders. TEXT Bottom
 * sits on the font descent, so renderers must keep `Baseline*` and
 * `Bottom*` distinct.
 */
export enum AcGiMTextAttachmentPoint {
  TopLeft = 1,
  TopCenter = 2,
  TopRight = 3,
  MiddleLeft = 4,
  MiddleCenter = 5,
  MiddleRight = 6,
  BottomLeft = 7,
  BottomCenter = 8,
  BottomRight = 9,
  /** Baseline-left point (for DXF TEXT/ATTRIB with valign=BASELINE). */
  BaselineLeft = 10,
  /** Baseline-center point. */
  BaselineCenter = 11,
  /** Baseline-right point. */
  BaselineRight = 12,
  /** Baseline-aligned point (ObjectARX `kBaseAlign`). */
  BaselineAlign = 13,
  /** Bottom-aligned point (ObjectARX `kBottomAlign`). */
  BottomAlign = 14,
  /** Middle-aligned point (ObjectARX `kMiddleAlign`). */
  MiddleAlign = 15,
  /** Top-aligned point (ObjectARX `kTopAlign`). */
  TopAlign = 16,
  /** Baseline-fit point (ObjectARX `kBaseFit`). */
  BaselineFit = 17,
  /** Bottom-fit point (ObjectARX `kBottomFit`). */
  BottomFit = 18,
  /** Middle-fit point (ObjectARX `kMiddleFit`). */
  MiddleFit = 19,
  /** Top-fit point (ObjectARX `kTopFit`). */
  TopFit = 20,
  /**
   * Baseline-middle point (ObjectARX `kBaseMid`): DXF TEXT/ATTRIB with
   * horizontal mode Middle (group 72 = 4). AutoCAD ignores vertical mode
   * in that case. A valid second alignment point (group 11) is required.
   * The alignment point is the centre of the AutoCAD justification box
   * (drawn glyphs, blank-character cells, and underline/overline/strike
   * lines), measured before oblique shear.
   */
  BaselineMid = 21,
  /** Bottom-middle point (ObjectARX `kBottomMid`). */
  BottomMid = 22,
  /** Middle-middle point (ObjectARX `kMiddleMid`). */
  MiddleMid = 23,
  /** Top-middle point (ObjectARX `kTopMid`). */
  TopMid = 24
}

export interface AcGiMTextData {
  text: string
  height: number
  width: number
  position: AcGePoint3dLike
  rotation?: number
  directionVector?: AcGeVector3dLike
  attachmentPoint?: AcGiMTextAttachmentPoint
  drawingDirection?: AcGiMTextFlowDirection
  /**
   * AutoCAD DXF group-44 line spacing factor.
   * Ratio of actual baseline spacing to single spacing (`5/3` of text height).
   * Default is `1.0`.
   */
  lineSpaceFactor?: number
  /**
   * AutoCAD DXF group-73 line spacing style.
   * `1` = At Least (default when omitted/`0`): spacing is at least the text
   * height when the factor would pack lines tighter than that.
   * `2` = Exact: use `lineSpaceFactor` even when lines overlap.
   */
  lineSpaceStyle?: number
  widthFactor?: number
  /**
   * True when the text is the value of a field (`AcDbObject.hasFields`).
   * Viewers may shade it like AutoCAD's FIELDDISPLAY; the shading is never
   * plotted, so print/export renderers should ignore it.
   */
  hasFields?: boolean
  /**
   * True for single-line TEXT/ATTRIB/ATTDEF. Renderers then justify with
   * AutoCAD's TEXT rules against the unslanted justification box: Center
   * and Middle share the box midpoint horizontally, Right uses its right
   * edge, MC/ML/MR sit at half the text height, Bottom sits on the font
   * descent, and Middle (`BaselineMid`) sits at the box midpoint including
   * descenders. Unknown attachment values must not fall through to TopLeft.
   * MTEXT keeps column-relative attachment and must leave this unset.
   */
  textJustification?: boolean
}

export interface AcGiTextStyle {
  name: string
  standardFlag: number
  fixedTextHeight: number
  widthFactor: number
  /** Obliquing angle in degrees. */
  obliqueAngle: number
  textGenerationFlag: number
  lastHeight: number
  font: string
  bigFont: string
  extendedFont?: string
}
