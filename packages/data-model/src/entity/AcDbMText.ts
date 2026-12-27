import { AcCmColor } from '@mlightcad/common'
import {
  AcGeArea2d,
  AcGeBox3d,
  AcGeMathUtil,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGePolyline2d,
  acgeTransformWcsPointToOcs,
  AcGeVector3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import { AcGiRenderer, AcGiTextStyle } from '@mlightcad/graphic-interface'
import {
  AcGiMTextAttachmentPoint,
  AcGiMTextData,
  AcGiMTextFlowDirection
} from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type {
  AcDbCloneDependencies,
  AcDbIdMapping
} from '../base/AcDbIdMapping.js'
import {
  type AcDbAnnotationScaleContext,
  type AcDbAnnotationScaleDrawInfo,
  acdbAnnotativeModelHeight,
  acdbAnnotativePaperHeight,
  acdbBuildAnnotationScaleDrawInfo,
  acdbGetAnnotationScaleContexts,
  acdbGetAnnotative,
  acdbIsAnnotativeObject,
  acdbMatchAnnotationScaleContext,
  acdbSetAnnotative
} from '../misc/AcDbAnnotationScale.js'
import { acdbHasInlineByBlockColor } from '../misc/AcDbInlineByBlockColor.js'
import { AcDbOsnapMode } from '../misc/AcDbOsnapMode.js'
import { AcDbMTextObjectContextData } from '../object/AcDbMTextObjectContextData.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'
import {
  acdbCreateProperty,
  acdbPoint3dProperties,
  acdbVector3dProperties
} from './AcDbEntityPropertyHelpers.js'
import {
  acdbGetOcsAxes,
  acdbMTextToPlainParagraphs,
  acdbWrapPlainParagraph
} from './AcDbExplodeHelpers.js'
import { acdbMovePrimaryGripPointAt } from './AcDbGripHelpers.js'
import {
  acdbApplyMTextMirrtextPolicy,
  acdbComputeMirroredReadableAnchor,
  acdbResolveMirrtext
} from './AcDbMirrtext.js'
import {
  AcDbText,
  AcDbTextHorizontalMode,
  AcDbTextVerticalMode
} from './AcDbText.js'
import {
  acdbCollectMTextOrientedCorners,
  acdbGetLocalBoundsFromAttachment,
  acdbMTextBackgroundMaskPadding,
  acdbResolveMTextLayoutMetrics
} from './AcDbTextExtentsHelpers.js'
import { acdbIsMirroring, acdbTransformNormal } from './AcDbTransformHelpers.js'

/**
 * Represents a multiline text (mtext) entity in AutoCAD.
 *
 * A multiline text entity is a 2D geometric object that displays formatted text
 * with support for multiple lines, word wrapping, and rich text formatting.
 * MText entities are more advanced than regular text entities and support
 * features like background fills, line spacing, and attachment points.
 *
 * @example
 * ```typescript
 * // Create a multiline text entity
 * const mtext = new AcDbMText();
 * mtext.contents = "This is a\nmultiline text\nwith formatting";
 * mtext.height = 2.5;
 * mtext.width = 20;
 * mtext.location = new AcGePoint3d(0, 0, 0);
 * mtext.attachmentPoint = AcGiMTextAttachmentPoint.TopLeft;
 *
 * // Access mtext properties
 * console.log(`Contents: ${mtext.contents}`);
 * console.log(`Height: ${mtext.height}`);
 * console.log(`Width: ${mtext.width}`);
 * ```
 */
export class AcDbMText extends AcDbEntity {
  /** The entity type name */
  static override typeName: string = 'MText'

  override get dxfTypeName() {
    return 'MTEXT'
  }

  /** The height of the text */
  private _height: number
  /** The maximum width for word wrap formatting */
  private _width: number
  /** Cached actual text extents width from the source drawing, when available */
  private _extentsWidth: number
  /** Cached actual text extents height from the source drawing, when available */
  private _extentsHeight: number
  /** The text contents */
  private _contents: string
  /** The line spacing style */
  private _lineSpacingStyle: number
  /** The line spacing factor */
  private _lineSpacingFactor: number
  /** Whether background fill / mask is enabled (DXF group 90 ≠ 0) */
  private _backgroundFill: boolean
  /**
   * When true, the mask uses the drawing / layout background colour
   * (DXF group 90 = 2 or 3) instead of {@link backgroundFillColor}.
   */
  private _useBackgroundColor: boolean
  /** The background fill color (RGB integer, or ACI when ≤ 255) */
  private _backgroundFillColor: number
  /** The background scale factor */
  private _backgroundScaleFactor: number
  /** The background fill transparency */
  private _backgroundFillTransparency: number
  /** The rotation angle in radians */
  private _rotation: number
  /** The text style name */
  private _styleName: string
  /** The location point of the text */
  private _location: AcGePoint3d
  /** The attachment point for the text */
  private _attachmentPoint: AcGiMTextAttachmentPoint
  /** The direction vector of the text */
  private _direction: AcGeVector3d
  /** The drawing direction of the text */
  private _drawingDirection: AcGiMTextFlowDirection
  /** Extrusion / plane normal (DXF group 210). */
  private _normal = new AcGeVector3d(0, 0, 1)
  /** Annotation height when embedded in ATTRIB (DXF group 46). */
  private _annotationHeight = 0
  /** Column type (DXF group 75). */
  private _columnType = 0
  /** Column count (DXF group 76). */
  private _columnCount = 0
  /** Column flow reversed (DXF group 78). */
  private _columnFlowReversed = false
  /** Column auto height (DXF group 79). */
  private _columnAutoHeight = false
  /** Column width (DXF group 48). */
  private _columnWidth = 0
  /** Column gutter (DXF group 49). */
  private _columnGutter = 0

  /**
   * Creates a new multiline text entity.
   *
   * This constructor initializes an mtext entity with default values.
   * The contents are empty, height and width are 0, and the location is at the origin.
   *
   * @example
   * ```typescript
   * const mtext = new AcDbMText();
   * mtext.contents = "Sample multiline text";
   * mtext.height = 3.0;
   * mtext.width = 15;
   * ```
   */
  constructor() {
    super()
    this._contents = ''
    this._height = 0
    this._width = 0
    this._extentsWidth = 0
    this._extentsHeight = 0
    this._lineSpacingFactor = 1.0
    this._lineSpacingStyle = 0
    this._backgroundFill = false
    this._useBackgroundColor = false
    this._backgroundFillColor = 0xc8c8c8
    this._backgroundFillTransparency = 1
    this._backgroundScaleFactor = 1
    this._rotation = 0
    this._styleName = ''
    this._location = new AcGePoint3d()
    this._attachmentPoint = AcGiMTextAttachmentPoint.TopLeft
    this._direction = new AcGeVector3d(1, 0, 0)
    this._drawingDirection = AcGiMTextFlowDirection.LEFT_TO_RIGHT
  }

  /**
   * Gets the contents of the mtext object.
   *
   * This returns a string that contains the contents of the mtext object.
   * Formatting data used for word wrap calculations is removed.
   *
   * @returns The text contents
   *
   * @example
   * ```typescript
   * const contents = mtext.contents;
   * console.log(`Text contents: ${contents}`);
   * ```
   */
  get contents() {
    return this._contents
  }

  /**
   * Sets the contents of the mtext object.
   *
   * @param value - The new text contents
   *
   * @example
   * ```typescript
   * mtext.contents = "New multiline\ntext content";
   * ```
   */
  set contents(value: string) {
    this._contents = value
  }

  /** @inheritdoc */
  override get hasInlineByBlockColor() {
    return acdbHasInlineByBlockColor(this.contents)
  }

  /**
   * Gets the height of the text.
   *
   * @returns The text height
   *
   * @example
   * ```typescript
   * const height = mtext.height;
   * console.log(`Text height: ${height}`);
   * ```
   */
  get height() {
    return this._height
  }

  /**
   * Sets the height of the text.
   *
   * @param value - The new text height
   *
   * @example
   * ```typescript
   * mtext.height = 5.0;
   * ```
   */
  set height(value: number) {
    this._height = value
  }

  /**
   * Whether this MTEXT is annotative (AcadAnnotative XDATA and/or scale contexts).
   */
  get annotative() {
    return acdbGetAnnotative(this)
  }
  set annotative(value: boolean) {
    acdbSetAnnotative(this, value)
  }

  /**
   * Gets the maximum width setting used by the MText object for word wrap formatting.
   *
   * It is possible that none of the lines resulting from word wrap formatting will
   * reach this width value. Words which exceed this width value will not be broken,
   * but will extend beyond the given width.
   *
   * @returns The maximum width for word wrap
   *
   * @example
   * ```typescript
   * const width = mtext.width;
   * console.log(`Text width: ${width}`);
   * ```
   */
  get width() {
    return this._width
  }

  /**
   * Sets the maximum width setting used by the MText object for word wrap formatting.
   *
   * @param value - The new maximum width for word wrap
   *
   * @example
   * ```typescript
   * mtext.width = 25;
   * ```
   */
  set width(value: number) {
    this._width = value
  }

  /**
   * Gets the cached actual text extents width from the source file.
   *
   * When present, this reflects the rendered width of the MTEXT content and is
   * preferred over {@link width} (reference/wrap width) for layout calculations.
   */
  get extentsWidth() {
    return this._extentsWidth
  }

  set extentsWidth(value: number) {
    this._extentsWidth = value
  }

  /**
   * Gets the cached actual text extents height from the source file (DXF group 43).
   *
   * When present, this reflects the rendered height of the MTEXT content
   * (including SHX em-box / descenders beyond nominal cap-height) and is
   * preferred over the line-count estimate for background-mask and extents.
   */
  get extentsHeight() {
    return this._extentsHeight
  }

  set extentsHeight(value: number) {
    this._extentsHeight = value
  }

  /**
   * Gets the rotation angle of the text.
   *
   * The rotation angle is relative to the X axis of the text's OCS, with positive
   * angles going counterclockwise when looking down the Z axis toward the origin.
   *
   * @returns The rotation angle in radians
   *
   * @example
   * ```typescript
   * const rotation = mtext.rotation;
   * console.log(`Rotation: ${rotation} radians (${rotation * 180 / Math.PI} degrees)`);
   * ```
   */
  get rotation() {
    return this._rotation
  }
  set rotation(value: number) {
    this._rotation = value
  }

  /**
   * The line spacing factor (DXF group 44).
   *
   * Ratio of actual baseline spacing to AutoCAD single spacing
   * (`5/3` of text height). Valid range is typically 0.25–4.00; default is 1.0.
   */
  get lineSpacingFactor() {
    return this._lineSpacingFactor
  }
  set lineSpacingFactor(value: number) {
    this._lineSpacingFactor = value
  }

  /**
   * The line spacing style.
   */
  get lineSpacingStyle() {
    return this._lineSpacingStyle
  }
  set lineSpacingStyle(value: number) {
    this._lineSpacingStyle = value
  }

  /**
   * Toggle the background fill / mask on or off.
   *
   * Matches ObjectARX `AcDbMText::setBackgroundFill`: enabling fill without a
   * previously assigned colour leaves the default RGB (200,200,200). The colour
   * is not reset on every assignment so DXF / converter round-trips keep group
   * 63 / 421 values when group 90 is applied first or last.
   */
  get backgroundFill() {
    return this._backgroundFill
  }
  set backgroundFill(value: boolean) {
    this._backgroundFill = value
    if (!value) {
      this._useBackgroundColor = false
    }
  }

  /**
   * When true, the mask uses the drawing window / layout background colour
   * (DXF group 90 = 2 or 3) instead of {@link backgroundFillColor}.
   */
  get useBackgroundColor() {
    return this._useBackgroundColor
  }
  set useBackgroundColor(value: boolean) {
    this._useBackgroundColor = value
    if (value) {
      this._backgroundFill = true
    }
  }

  /**
   * The background fill color. Valid only when background fill is enabled and
   * {@link useBackgroundColor} is false. Stored as an RGB integer; ACI indices
   * 1–255 are also accepted and resolved at draw / DXF-out time.
   */
  get backgroundFillColor() {
    return this._backgroundFillColor
  }
  set backgroundFillColor(value: number) {
    this._backgroundFillColor = value
  }

  /**
   * The background fill transparency. This property is valid only if background fill is enable.
   */
  get backgroundFillTransparency() {
    return this._backgroundFillTransparency
  }
  set backgroundFillTransparency(value: number) {
    this._backgroundFillTransparency = value
  }

  /**
   * Background mask border offset factor (DXF group 45).
   * `1.0` fits the text; values above `1` extend the mask by
   * `(factor - 1) × textHeight` on each side.
   */
  get backgroundScaleFactor() {
    return this._backgroundScaleFactor
  }
  set backgroundScaleFactor(value: number) {
    this._backgroundScaleFactor = value
  }

  /**
   * The style name stored in text ttyle table record and used by this text entity
   */
  get styleName() {
    return this._styleName
  }
  set styleName(value: string) {
    this._styleName = value
  }

  /**
   * The insertion point of this mtext entity.
   */
  get location() {
    return this._location
  }
  set location(value: AcGePoint3dLike) {
    this._location.copy(value)
  }

  /**
   * The attachment point value which determines how the text will be oriented around the insertion point
   * of the mtext object. For example, if the attachment point is AcGiAttachmentPoint.MiddleCenter, then
   * the text body will be displayed such that the insertion point appears at the geometric center of the
   * text body.
   */
  get attachmentPoint() {
    return this._attachmentPoint
  }
  set attachmentPoint(value: AcGiMTextAttachmentPoint) {
    this._attachmentPoint = value
  }

  /**
   * Represent the X axis ("horizontal") for the text. This direction vector is used to determine the text
   * flow direction.
   */
  get direction(): AcGeVector3d {
    return this._direction
  }
  set direction(value: AcGeVector3dLike) {
    this._direction.copy(value)
  }

  get drawingDirection() {
    return this._drawingDirection
  }
  set drawingDirection(value: AcGiMTextFlowDirection) {
    this._drawingDirection = value
  }

  /** Extrusion / plane normal (DXF group 210). */
  get normal(): AcGeVector3d {
    return this._normal
  }
  set normal(value: AcGeVector3dLike) {
    this._normal.copy(value)
  }

  /** Annotation height when MTEXT is embedded in ATTRIB (DXF group 46). */
  get annotationHeight() {
    return this._annotationHeight
  }
  set annotationHeight(value: number) {
    this._annotationHeight = value
  }

  /** Column type (DXF group 75). */
  get columnType() {
    return this._columnType
  }
  set columnType(value: number) {
    this._columnType = value
  }

  /** Column count (DXF group 76). */
  get columnCount() {
    return this._columnCount
  }
  set columnCount(value: number) {
    this._columnCount = value
  }

  /** Whether column flow is reversed (DXF group 78). */
  get columnFlowReversed() {
    return this._columnFlowReversed
  }
  set columnFlowReversed(value: boolean) {
    this._columnFlowReversed = value
  }

  /** Whether columns use auto height (DXF group 79). */
  get columnAutoHeight() {
    return this._columnAutoHeight
  }
  set columnAutoHeight(value: boolean) {
    this._columnAutoHeight = value
  }

  /** Column width (DXF group 48). */
  get columnWidth() {
    return this._columnWidth
  }
  set columnWidth(value: number) {
    this._columnWidth = value
  }

  /** Column gutter (DXF group 49). */
  get columnGutter() {
    return this._columnGutter
  }
  set columnGutter(value: number) {
    this._columnGutter = value
  }

  /**
   * Resolves height / width / insertion / orientation for the active
   * annotation scale (CANNOSCALE), matching {@link subWorldDraw}.
   */
  resolveAnnotativePresentation(): {
    height: number
    width: number
    extentsWidth: number
    extentsHeight: number
    position: AcGePoint3d
    direction: AcGeVector3d
    attachmentPoint: AcGiMTextAttachmentPoint
    preferred?: AcDbAnnotationScaleContext
    annotationScale?: AcDbAnnotationScaleDrawInfo
  } {
    const contexts = acdbGetAnnotationScaleContexts(this)
    const isAnnotative = contexts.length > 0 || acdbIsAnnotativeObject(this)

    let height = this.height
    let position = this._location
    let direction = this.direction
    let attachmentPoint = this.attachmentPoint
    let width = this.width
    let extentsWidth = this.extentsWidth
    let extentsHeight = this.extentsHeight
    let preferred: AcDbAnnotationScaleContext | undefined
    let annotationScale: AcDbAnnotationScaleDrawInfo | undefined

    if (isAnnotative && contexts.length > 0) {
      const paperHeight = acdbAnnotativePaperHeight(this.height, contexts)
      preferred =
        acdbMatchAnnotationScaleContext(contexts, this.database?.cannoscale) ??
        contexts.find(c => c.isDefault) ??
        contexts[0]
      height = acdbAnnotativeModelHeight(
        paperHeight,
        preferred.scale.scaleFactor
      )
      const ctx = preferred.contextData
      let contextHasExtentsHeight = false
      if (ctx instanceof AcDbMTextObjectContextData) {
        position = ctx.insertionPoint
        direction = ctx.direction
        attachmentPoint = ctx.attachmentPoint
        if (ctx.definedWidth > 0) width = ctx.definedWidth
        if (ctx.extentsWidth > 0) extentsWidth = ctx.extentsWidth
        if (ctx.extentsHeight > 0) {
          extentsHeight = ctx.extentsHeight
          contextHasExtentsHeight = true
        }
      }
      // Entity group 43 is measured at the entity's stored (default-scale)
      // height. When presentation height was remapped for another scale and
      // the preferred context did not supply its own 43, scale proportionally
      // so mask / geometricExtents track the remapped glyphs.
      if (
        !contextHasExtentsHeight &&
        this.height > 0 &&
        Math.abs(height - this.height) > 1e-9
      ) {
        extentsHeight =
          extentsHeight > 0 ? extentsHeight * (height / this.height) : 0
      }
      annotationScale = acdbBuildAnnotationScaleDrawInfo(contexts, preferred)
    }

    return {
      height,
      width,
      extentsWidth,
      extentsHeight,
      position,
      direction,
      attachmentPoint,
      preferred,
      annotationScale
    }
  }

  /**
   * @inheritdoc
   */
  get geometricExtents(): AcGeBox3d {
    const box = new AcGeBox3d()
    const presentation = this.resolveAnnotativePresentation()
    const layout = acdbResolveMTextLayoutMetrics({
      contents: this.contents,
      height: presentation.height,
      width: presentation.width,
      extentsWidth: presentation.extentsWidth,
      extentsHeight: presentation.extentsHeight,
      lineSpacingFactor: this.lineSpacingFactor,
      lineSpacingStyle: this.lineSpacingStyle,
      attachmentPoint: presentation.attachmentPoint,
      rotation: this.rotation,
      direction: presentation.direction,
      location: presentation.position
    })
    const padding = this.backgroundFill
      ? acdbMTextBackgroundMaskPadding(
          this.backgroundScaleFactor,
          presentation.height
        )
      : 0
    for (const corner of acdbCollectMTextOrientedCorners(layout, padding)) {
      box.expandByPoint(corner)
    }
    if (box.isEmpty()) {
      box.expandByPoint(presentation.position)
    }
    return box
  }

  /**
   * Gets the grip points for this mtext entity.
   *
   * @returns Array containing the mtext location (insertion point).
   */
  subGetGripPoints() {
    return [this.resolveAnnotativePresentation().position]
  }

  /** @inheritdoc */
  subMoveGripPointsAt(indices: number[], offset: AcGeVector3dLike) {
    const { preferred } = this.resolveAnnotativePresentation()
    const ctx = preferred?.contextData
    if (ctx instanceof AcDbMTextObjectContextData) {
      acdbMovePrimaryGripPointAt(indices, offset, ctx.insertionPoint)
      // Keep the entity record in sync when editing the default representation.
      if (preferred?.isDefault) {
        acdbMovePrimaryGripPointAt(indices, offset, this._location)
      }
      return this
    }
    acdbMovePrimaryGripPointAt(indices, offset, this._location)
    return this
  }

  /**
   * Gets the object snap points for this mtext.
   *
   * Object snap points are precise points that can be used for positioning
   * when drawing or editing. This method provides snap points based on the
   * specified snap mode.
   *
   * @param osnapMode - The object snap mode
   * @param _pickPoint - The point where the user picked
   * @param _lastPoint - The last point
   * @param snapPoints - Array to populate with snap points
   */
  subGetOsnapPoints(
    osnapMode: AcDbOsnapMode,
    _pickPoint: AcGePoint3dLike,
    _lastPoint: AcGePoint3dLike,
    snapPoints: AcGePoint3dLike[]
  ) {
    if (AcDbOsnapMode.Insertion === osnapMode) {
      snapPoints.push(this.resolveAnnotativePresentation().position)
    }
  }

  /**
   * Transforms this mtext by the specified matrix.
   *
   * When `matrix` is a mirror, **MIRRTEXT** controls whether the paragraph
   * stays readable (`0`, default) or is truly mirrored (`1`).
   */
  transformBy(matrix: AcGeMatrix3d) {
    return this.transformByWithMirrtext(matrix, acdbResolveMirrtext(this))
  }

  /**
   * Returns a transformed copy, applying **MIRRTEXT** from this entity's
   * database (not the detached clone's).
   */
  override getTransformedCopy(matrix: AcGeMatrix3d) {
    const copy = this.clone()
    copy.transformByWithMirrtext(matrix, acdbResolveMirrtext(this))
    return copy
  }

  /**
   * Geometric MTEXT transform plus an explicit MIRRTEXT policy value.
   */
  private transformByWithMirrtext(matrix: AcGeMatrix3d, mirrtext: number) {
    // Pre-transform defined box (AutoCAD mirrors the wrap rectangle, not just
    // the insertion point) for MIRRTEXT=0 readable rematch.
    const oldLocation = this._location.clone()
    const oldRotation = this._rotation
    const oldDirection =
      this._direction.lengthSq() > 0
        ? this._direction.clone()
        : new AcGeVector3d(
            Math.cos(this._rotation),
            Math.sin(this._rotation),
            0
          )
    // AutoCAD mirrors the defined wrap rectangle (DXF group 41), not the
    // tighter content extents — pass extentsWidth/Height 0 so layout uses
    // the reference width and the line-count height estimate.
    const layout = acdbResolveMTextLayoutMetrics({
      contents: this.contents,
      height: this._height,
      width: this._width,
      extentsWidth: 0,
      extentsHeight: 0,
      lineSpacingFactor: this.lineSpacingFactor,
      lineSpacingStyle: this.lineSpacingStyle,
      attachmentPoint: this._attachmentPoint,
      rotation: oldRotation,
      direction: oldDirection,
      location: oldLocation
    })
    const localBounds = acdbGetLocalBoundsFromAttachment(
      layout.width,
      layout.height,
      this._attachmentPoint
    )

    const origin = this._location.clone()
    const xDir = oldDirection.clone().normalize()
    const yDir = new AcGeVector3d(-xDir.y, xDir.x, xDir.z)
    if (yDir.lengthSq() === 0) {
      yDir.set(0, 1, 0)
    }
    yDir.normalize()

    const xAxisPoint = origin.clone().add(xDir)
    const yAxisPoint = origin.clone().add(yDir)

    origin.applyMatrix4(matrix)
    xAxisPoint.applyMatrix4(matrix)
    yAxisPoint.applyMatrix4(matrix)

    const xAxis = new AcGeVector3d(xAxisPoint).sub(origin)
    const yAxis = new AcGeVector3d(yAxisPoint).sub(origin)
    const xScale = xAxis.length()
    const yScale = yAxis.length()

    this._location.copy(origin)
    if (xScale > 0) {
      this._direction.copy(xAxis).normalize()
      this._rotation = Math.atan2(this._direction.y, this._direction.x)
      this._width *= xScale
      if (this._extentsWidth > 0) {
        this._extentsWidth *= xScale
      }
      this._columnWidth *= xScale
      this._columnGutter *= xScale
    }
    if (yScale > 0) {
      this._height *= yScale
      this._annotationHeight *= yScale
      if (this._extentsHeight > 0) {
        this._extentsHeight *= yScale
      }
    }
    this._normal.copy(acdbTransformNormal(this._normal, matrix))
    acdbApplyMTextMirrtextPolicy(this, matrix, xAxis, yAxis, mirrtext)

    // MIRRTEXT=0: TopLeft at x with width w → location -(x+w), still TopLeft.
    if (
      mirrtext === 0 &&
      acdbIsMirroring(matrix) &&
      (layout.width > 0 || layout.height > 0)
    ) {
      const correctAnchor = acdbComputeMirroredReadableAnchor(
        matrix,
        oldLocation,
        oldRotation,
        oldDirection,
        localBounds,
        this._rotation,
        this._direction
      )
      this._location.copy(correctAnchor)
    }
    return this
  }

  /**
   * Explodes this multiline text into one single-line {@link AcDbText} per
   * displayed line, like AutoCAD EXPLODE.
   *
   * Paragraphs are split at paragraph breaks and wrapped to the defined
   * width, lines are spaced with the line-spacing factor and justified
   * according to the attachment point (left / center / right). Inline
   * formatting (fonts, colors, heights inside the text) is not kept, and
   * wrapping uses estimated character widths, so line breaks approximate the
   * font-accurate breaks AutoCAD computes. Empty lines produce no text.
   */
  protected override subExplode(): AcDbEntity[] {
    const { height, width, position, direction, attachmentPoint } =
      this.resolveAnnotativePresentation()
    if (!(height > 0)) return []

    const lines = acdbMTextToPlainParagraphs(this.contents).flatMap(paragraph =>
      acdbWrapPlainParagraph(paragraph, width, height)
    )
    if (lines.every(line => line.trim() === '')) return []

    const normal = new AcGeVector3d(this._normal).normalize()
    const xAxis =
      direction.lengthSq() > 0
        ? direction.clone().normalize()
        : new AcGeVector3d(
            Math.cos(this._rotation),
            Math.sin(this._rotation),
            0
          )
    const yAxis = new AcGeVector3d().crossVectors(normal, xAxis).normalize()
    const ocs = acdbGetOcsAxes(normal)
    const rotation = Math.atan2(xAxis.dot(ocs.yAxis), xAxis.dot(ocs.xAxis))

    const spacingFactor = Math.max(this.lineSpacingFactor, 0) * (5 / 3)
    const step =
      height *
      (this.lineSpacingStyle === 2 ? spacingFactor : Math.max(spacingFactor, 1))
    const totalHeight = height + (lines.length - 1) * step

    // Attachment point 1..9: rows top / middle / bottom, columns left /
    // center / right.
    const index = Math.min(Math.max(attachmentPoint, 1), 9) - 1
    const row = Math.floor(index / 3)
    const column = index % 3
    const top = row === 0 ? 0 : row === 1 ? totalHeight / 2 : totalHeight
    const horizontalMode =
      column === 0
        ? AcDbTextHorizontalMode.LEFT
        : column === 1
          ? AcDbTextHorizontalMode.CENTER
          : AcDbTextHorizontalMode.RIGHT

    const texts: AcDbEntity[] = []
    lines.forEach((line, i) => {
      if (line.trim() === '') return
      const baseline = top - height - i * step
      const wcs = new AcGePoint3d(position).addScaledVector(yAxis, baseline)
      const ocsPoint = new AcGePoint3d(acgeTransformWcsPointToOcs(wcs, normal))
      const text = new AcDbText()
      text.setPropertiesFrom(this)
      text.textString = line
      text.height = height
      text.styleName = this.styleName
      text.rotation = rotation
      text.normal = normal
      text.position = ocsPoint
      text.horizontalMode = horizontalMode
      text.verticalMode = AcDbTextVerticalMode.BASELINE
      if (horizontalMode !== AcDbTextHorizontalMode.LEFT) {
        text.alignmentPoint = ocsPoint
      }
      texts.push(text)
    })
    return texts
  }

  /**
   * Returns the full property definition for this mtext entity, including
   * general group and geometry group.
   *
   * The geometry group exposes editable start/end coordinates via
   * {@link AcDbPropertyAccessor} so the property palette can update
   * the mtext in real-time.
   *
   * Each property is an {@link AcDbEntityRuntimeProperty}.
   */
  get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [
        this.getGeneralProperties(),
        {
          groupName: 'text',
          properties: [
            {
              name: 'contents',
              type: 'string',
              editable: true,
              accessor: {
                get: () => this.contents,
                set: (v: string) => {
                  this.contents = v
                }
              }
            },
            {
              name: 'annotative',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.annotative,
                set: (v: boolean) => {
                  this.annotative = v
                }
              }
            },
            {
              name: 'styleName',
              type: 'string',
              editable: true,
              accessor: {
                get: () => this.styleName,
                set: (v: string) => {
                  this.styleName = v
                }
              }
            },
            {
              name: 'attachmentPoint',
              type: 'enum',
              editable: true,
              options: [
                { label: AcGiMTextAttachmentPoint[1], value: 1 },
                { label: AcGiMTextAttachmentPoint[2], value: 2 },
                { label: AcGiMTextAttachmentPoint[3], value: 3 },
                { label: AcGiMTextAttachmentPoint[4], value: 4 },
                { label: AcGiMTextAttachmentPoint[5], value: 5 },
                { label: AcGiMTextAttachmentPoint[6], value: 6 },
                { label: AcGiMTextAttachmentPoint[7], value: 7 },
                { label: AcGiMTextAttachmentPoint[8], value: 8 },
                { label: AcGiMTextAttachmentPoint[9], value: 9 }
              ],
              accessor: {
                get: () => this.attachmentPoint,
                set: (v: AcGiMTextAttachmentPoint) => {
                  this.attachmentPoint = v
                }
              }
            },
            {
              name: 'drawingDirection',
              type: 'enum',
              editable: true,
              options: [
                { label: AcGiMTextFlowDirection[1], value: 1 },
                { label: AcGiMTextFlowDirection[2], value: 2 },
                { label: AcGiMTextFlowDirection[3], value: 3 },
                { label: AcGiMTextFlowDirection[4], value: 4 },
                { label: AcGiMTextFlowDirection[5], value: 5 }
              ],
              accessor: {
                get: () => this.drawingDirection,
                set: (v: number) => {
                  this.drawingDirection = v
                }
              }
            },
            {
              name: 'textHeight',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.height,
                set: (v: number) => {
                  if (Number.isFinite(v) && v > 0) this.height = v
                }
              }
            },
            {
              name: 'rotation',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.rotation,
                set: (v: number) => {
                  // Drawing prefers the direction vector, so keep both in sync.
                  this.rotation = v
                  this.direction = new AcGeVector3d(Math.cos(v), Math.sin(v), 0)
                }
              }
            },
            {
              name: 'lineSpacingFactor',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.lineSpacingFactor,
                set: (v: number) => {
                  this.lineSpacingFactor = v
                }
              }
            },
            {
              name: 'definedWidth',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.width,
                set: (v: number) => {
                  this.width = v
                }
              }
            },
            ...acdbVector3dProperties('direction', () => this.direction),
            acdbCreateProperty(
              'lineSpacingStyle',
              'enum',
              () => this.lineSpacingStyle,
              (value: number) => {
                this.lineSpacingStyle = value
              },
              [
                { label: 'AtLeast', value: 1 },
                { label: 'Exactly', value: 2 }
              ]
            ),
            {
              name: 'backgroundFill',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.backgroundFill,
                set: (v: boolean) => {
                  this.backgroundFill = v
                }
              }
            },
            {
              name: 'useBackgroundColor',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.useBackgroundColor,
                set: (v: boolean) => {
                  this.useBackgroundColor = v
                }
              }
            },
            {
              name: 'backgroundFillColor',
              type: 'int',
              editable: true,
              accessor: {
                get: () => this.backgroundFillColor,
                set: (v: number) => {
                  this.backgroundFillColor = v
                }
              }
            },
            {
              name: 'backgroundScaleFactor',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.backgroundScaleFactor,
                set: (v: number) => {
                  this.backgroundScaleFactor = v
                }
              }
            },
            {
              name: 'annotationHeight',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.annotationHeight,
                set: (v: number) => {
                  this.annotationHeight = v
                }
              }
            },
            acdbCreateProperty(
              'columnType',
              'enum',
              () => this.columnType,
              (value: number) => {
                this.columnType = value
              },
              [
                { label: 'NoColumns', value: 0 },
                { label: 'Static', value: 1 },
                { label: 'Dynamic', value: 2 }
              ]
            ),
            {
              name: 'columnCount',
              type: 'int',
              editable: true,
              accessor: {
                get: () => this.columnCount,
                set: (v: number) => {
                  this.columnCount = v
                }
              }
            },
            {
              name: 'columnWidth',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.columnWidth,
                set: (v: number) => {
                  this.columnWidth = v
                }
              }
            },
            {
              name: 'columnGutter',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.columnGutter,
                set: (v: number) => {
                  this.columnGutter = v
                }
              }
            },
            {
              name: 'columnAutoHeight',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.columnAutoHeight,
                set: (v: boolean) => {
                  this.columnAutoHeight = v
                }
              }
            },
            {
              name: 'columnFlowReversed',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.columnFlowReversed,
                set: (v: boolean) => {
                  this.columnFlowReversed = v
                }
              }
            },
            {
              name: 'backgroundFillTransparency',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.backgroundFillTransparency,
                set: (v: number) => {
                  this.backgroundFillTransparency = v
                }
              }
            },
            {
              name: 'extentsWidth',
              type: 'float',
              editable: false,
              accessor: {
                get: () => this.extentsWidth
              }
            },
            {
              name: 'extentsHeight',
              type: 'float',
              editable: false,
              accessor: {
                get: () => this.extentsHeight
              }
            }
          ]
        },
        {
          groupName: 'geometry',
          properties: [
            ...acdbPoint3dProperties(
              'location',
              () => this.location,
              value => {
                this.location = value
              }
            ),
            ...acdbVector3dProperties('normal', () => this.normal)
          ]
        }
      ]
    }
  }

  private getTextStyle(): AcGiTextStyle {
    const style = this.database.tables.textStyleTable.resolveAt(this.styleName)

    if (!style) {
      throw new Error('No valid text style found in text style table.')
    }
    return style.textStyle
  }

  /**
   * Draws this entity using the specified renderer.
   *
   * @param renderer - The renderer to use for drawing
   * @param delay - The flag to delay creating one rendered entity and just create one dummy
   * entity. Renderer can delay heavy calculation operation to avoid blocking UI when this flag
   * is true.
   * @returns The rendered entity, or undefined if drawing failed
   */
  subWorldDraw(renderer: AcGiRenderer, delay?: boolean) {
    const {
      height,
      width,
      extentsWidth,
      extentsHeight,
      position,
      direction,
      attachmentPoint,
      annotationScale
    } = this.resolveAnnotativePresentation()

    const entities = []
    const background = this.drawBackgroundMask(
      renderer,
      height,
      width,
      extentsWidth,
      extentsHeight,
      position,
      direction,
      attachmentPoint
    )
    if (background) {
      entities.push(background)
    }

    const mtextData: AcGiMTextData = {
      text: this.contents,
      height,
      width,
      position,
      rotation: this.rotation,
      directionVector: direction,
      attachmentPoint,
      drawingDirection: this.drawingDirection,
      lineSpaceFactor: this.lineSpacingFactor,
      lineSpaceStyle: this.lineSpacingStyle
    }
    const textDrawable = renderer.mtext(mtextData, this.getTextStyle(), delay)
    if (textDrawable) {
      entities.push(textDrawable)
    }

    const drawable =
      entities.length === 0
        ? undefined
        : entities.length === 1
          ? entities[0]
          : renderer.group(entities)
    if (drawable && annotationScale) {
      const userData = drawable.userData as {
        annotationScale?: AcDbAnnotationScaleDrawInfo
      }
      userData.annotationScale = annotationScale
    }
    // Mask meshes take a draw-order Z elevation when batched; scene-level
    // mesh-glyph InstancedMesh placements stay at Z=0. Keep glyphs as local
    // meshes in the same group so they allocate Z after the mask and stay on
    // top (canvas-coloured mask would otherwise hide the text).
    if (drawable && background && textDrawable) {
      const flag = { skipMeshGlyphInstancing: true as const }
      Object.assign(drawable.userData, flag)
      Object.assign(textDrawable.userData, flag)
    }
    return drawable
  }

  /**
   * Draws the object-level MTEXT background mask (DXF groups 90 / 63 / 45 / 421).
   *
   * The mask covers the whole MTEXT rectangle — AutoCAD does not support
   * per-run masking inside a single MTEXT entity.
   */
  private drawBackgroundMask(
    renderer: AcGiRenderer,
    textHeight: number,
    width: number,
    extentsWidth: number,
    extentsHeight: number,
    position: AcGePoint3d,
    direction: AcGeVector3d,
    attachmentPoint: AcGiMTextAttachmentPoint
  ) {
    if (!this.backgroundFill) return undefined

    const layout = acdbResolveMTextLayoutMetrics({
      contents: this.contents,
      height: textHeight,
      width,
      extentsWidth,
      extentsHeight,
      lineSpacingFactor: this.lineSpacingFactor,
      lineSpacingStyle: this.lineSpacingStyle,
      attachmentPoint,
      rotation: this.rotation,
      direction,
      location: position
    })
    if (layout.width <= 0 && layout.height <= 0) return undefined

    const padding = acdbMTextBackgroundMaskPadding(
      this.backgroundScaleFactor,
      textHeight
    )
    const corners = acdbCollectMTextOrientedCorners(layout, padding)
    if (corners.length < 3) return undefined

    const traits = renderer.subEntityTraits
    const previousColor = traits.color
    const previousIsColorByLayer = traits.isColorByLayer
    const previousFillType = traits.fillType
    const previousIsBackgroundFill = traits.isBackgroundFill
    const previousIsTextMask = traits.isTextMask
    const previousDrawOrder = traits.drawOrder

    traits.fillType = {
      solidFill: true,
      patternAngle: 0,
      definitionLines: []
    }
    traits.isTextMask = true
    // Same tier as wipeouts / linework (`0`), not hatch (`-1`). Hatch-tier
    // fills stay under all linework; the mask must occlude earlier entities
    // (AutoCAD draw order) and only sit behind this MTEXT's own glyphs.
    traits.drawOrder = 0
    if (this.useBackgroundColor) {
      // Fuse with MODELBKCOLOR / PAPERBKCOLOR. Clear ByLayer provenance so
      // renderers do not later rewrite the mask from the entity's ACI-7 layer
      // colour (black on light paper).
      traits.isBackgroundFill = true
      traits.isColorByLayer = false
    } else {
      traits.isBackgroundFill = false
      const fillColor = this.resolveBackgroundFillColor()
      traits.color = fillColor
      traits.isColorByLayer = false
    }

    const area = new AcGeArea2d()
    area.add(new AcGePolyline2d(corners, true))
    const entity = renderer.area(area)

    traits.color = previousColor
    traits.isColorByLayer = previousIsColorByLayer
    traits.fillType = previousFillType
    traits.isBackgroundFill = previousIsBackgroundFill
    traits.isTextMask = previousIsTextMask
    traits.drawOrder = previousDrawOrder
    return entity
  }

  /**
   * Resolves the mask fill colour from the stored RGB / ACI integer.
   *
   * ACI indices stay as ByACI so ACI 7 remains foreground and the renderer
   * can contrast it against the current canvas / layout background.
   */
  private resolveBackgroundFillColor(): AcCmColor {
    const value = this.backgroundFillColor
    const color = new AcCmColor()
    if (value > 0 && value <= 255) {
      color.colorIndex = value
      return color
    }
    color.setRGBValue(value >>> 0)
    return color
  }

  private encodeMTextContentsForDxf(contents: string): string {
    return (contents ?? '').replace(/\r\n|\r|\n/g, '\\P')
  }

  /**
   * Adds the text style this entity references.
   *
   * @param deps - Dependency collector.
   */
  override collectCloneDependencies(deps: AcDbCloneDependencies): void {
    super.collectCloneDependencies(deps)
    deps.addName('textStyle', this._styleName)
  }

  /**
   * Translates the text style name of a cloned entity.
   *
   * @param idMap - Id mapping of the current clone operation.
   */
  override translateClonedReferences(idMap: AcDbIdMapping): void {
    super.translateClonedReferences(idMap)
    this._styleName = idMap.translateName('textStyle', this._styleName)
  }

  /**
   * Writes DXF fields for this object.
   *
   * @param filer - DXF output writer.
   * @returns The instance (for chaining).
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbMText')
    filer.writePoint3d(10, this.location)
    filer.writeDouble(40, this.height)
    filer.writeDouble(41, this.width)
    if (this.extentsWidth > 0) {
      filer.writeDouble(42, this.extentsWidth)
    }
    if (this.extentsHeight > 0) {
      filer.writeDouble(43, this.extentsHeight)
    }
    // MTEXT contents use \P for paragraph breaks; raw newlines must not appear in DXF.
    // AutoCAD splits strings longer than 250 chars into group-3 chunks, with the
    // final remainder in group 1.
    filer.writeMTextContents(
      this.encodeMTextContentsForDxf(this.contents ?? '')
    )
    filer.writeString(7, this.styleName)
    filer.writeAngle(50, this.rotation)
    filer.writeVector3d(11, this.direction)
    filer.writeInt16(71, this.attachmentPoint)
    filer.writeInt16(72, this.drawingDirection)
    filer.writeInt16(73, this.lineSpacingStyle)
    filer.writeDouble(44, this.lineSpacingFactor)
    if (this.backgroundFill) {
      // DXF group 90: 1 = fill colour; 2 = window colour; 3 = canvas /
      // layout background (what AutoCAD writes for "Use drawing background").
      filer.writeInt16(90, this.useBackgroundColor ? 3 : 1)
      if (!this.useBackgroundColor) {
        const fill = this.backgroundFillColor >>> 0
        if (fill > 0 && fill <= 255) {
          // ACI colour index (DXF group 63).
          filer.writeInt16(63, fill)
        } else {
          // True-colour RGB (DXF group 421). Do not also write group 63 —
          // a packed RGB is not a valid ACI and confuses ACI-only readers.
          filer.writeInt32(421, fill)
        }
      }
      filer.writeInt32(441, this.backgroundFillTransparency)
      filer.writeDouble(45, this.backgroundScaleFactor)
    }
    if (this.annotationHeight !== 0) {
      filer.writeDouble(46, this.annotationHeight)
    }
    if (this.columnType !== 0) {
      filer.writeInt16(75, this.columnType)
      filer.writeInt16(76, this.columnCount)
      filer.writeInt16(78, this.columnFlowReversed ? 1 : 0)
      filer.writeInt16(79, this.columnAutoHeight ? 1 : 0)
      filer.writeDouble(48, this.columnWidth)
      filer.writeDouble(49, this.columnGutter)
    }
    filer.writeVector3d(210, this.normal)
    return this
  }

  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbMText')

    let lx = this.location.x
    let ly = this.location.y
    let lz = this.location.z
    let dx = this.direction.x
    let dy = this.direction.y
    let dz = this.direction.z
    let nx = this.normal.x
    let ny = this.normal.y
    let nz = this.normal.z
    let hasDirection = false
    const contentParts: string[] = []

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)
      switch (code) {
        case 10:
          lx = n
          break
        case 20:
          ly = n
          break
        case 30:
          lz = n
          break
        case 11:
          dx = n
          hasDirection = true
          break
        case 21:
          dy = n
          hasDirection = true
          break
        case 31:
          dz = n
          hasDirection = true
          break
        case 1:
        case 3:
          contentParts.push(String(item.value))
          break
        case 7:
          this.styleName = String(item.value)
          break
        case 40:
          this.height = n
          break
        case 41:
          this.width = n
          break
        case 42:
          if (n > 0) this.extentsWidth = n
          break
        case 43:
          // Actual rendered vertical extent (read-only in AutoCAD, but we use
          // it for background-mask / geometricExtents when opening files).
          if (n > 0) this.extentsHeight = n
          break
        case 44:
          this.lineSpacingFactor = n
          break
        case 45:
          this.backgroundScaleFactor = n
          break
        case 46:
          this.annotationHeight = n
          break
        case 48:
          this.columnWidth = n
          break
        case 49:
          this.columnGutter = n
          break
        case 50:
          this.rotation = AcGeMathUtil.degToRad(n)
          break
        case 71:
          this.attachmentPoint = n as AcGiMTextAttachmentPoint
          break
        case 72:
          this.drawingDirection = n as AcGiMTextFlowDirection
          break
        case 73:
          this.lineSpacingStyle = n
          break
        case 75:
          this.columnType = n
          break
        case 76:
          this.columnCount = n
          break
        case 78:
          this.columnFlowReversed = n !== 0
          break
        case 79:
          this.columnAutoHeight = n !== 0
          break
        case 90: {
          // 0 = off; 1 = colour fill; 2 = window; 3 = canvas background.
          // Bit 0x02 covers both 2 and 3 (and combinations with text-frame).
          const flags = n | 0
          this._backgroundFill = flags !== 0
          this._useBackgroundColor = (flags & 0x02) !== 0
          break
        }
        case 63:
          this.backgroundFillColor = n
          break
        case 421:
          // True-colour RGB background fill.
          this.backgroundFillColor = n >>> 0
          break
        case 441:
          this.backgroundFillTransparency = n
          break
        case 101:
          // Embedded object marker — drain remaining pairs until end of entity
          // (AutoCAD DXF / dxf-json skipEmbeddedObject behavior).
          while (!filer.atEndOfObject && !filer.atEof) {
            if (!filer.readItem()) break
          }
          break
        case 210:
          nx = n
          break
        case 220:
          ny = n
          break
        case 230:
          nz = n
          break
        case 100:
          // Unexpected further subclass — hand off.
          filer.pushBackItem(item)
          this.finishMTextDxfIn(
            contentParts,
            lx,
            ly,
            lz,
            dx,
            dy,
            dz,
            hasDirection,
            nx,
            ny,
            nz
          )
          return this
        default:
          // Unknown optional MTEXT codes — keep scanning (do not abort).
          break
      }
    }

    this.finishMTextDxfIn(
      contentParts,
      lx,
      ly,
      lz,
      dx,
      dy,
      dz,
      hasDirection,
      nx,
      ny,
      nz
    )
    return this
  }

  private finishMTextDxfIn(
    contentParts: string[],
    lx: number,
    ly: number,
    lz: number,
    dx: number,
    dy: number,
    dz: number,
    hasDirection: boolean,
    nx: number,
    ny: number,
    nz: number
  ) {
    if (contentParts.length > 0) {
      this.contents = contentParts.join('')
    }
    this.location = { x: lx, y: ly, z: lz }
    if (hasDirection) {
      this.direction = { x: dx, y: dy, z: dz }
    }
    const normal = new AcGeVector3d(nx, ny, nz)
    if (normal.lengthSq() > 0) {
      this.normal.copy(normal.normalize())
    }
  }
}
