import { AcCmColor } from '@mlightcad/common'
import {
  AcGeArea2d,
  AcGeBox3d,
  AcGeIntersectPrimitive,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGePolyline2d,
  AcGeSpline3d,
  AcGeVector3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import {
  AcGiEntity,
  AcGiLineWeight,
  AcGiMTextAttachmentPoint,
  AcGiMTextData,
  AcGiMTextFlowDirection,
  AcGiRenderer,
  AcGiStyleType,
  AcGiTextStyle
} from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type {
  AcDbCloneDependencies,
  AcDbIdMapping
} from '../base/AcDbIdMapping.js'
import type { AcDbTypedValue } from '../base/AcDbTypedValue.js'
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
import { DEFAULT_MLEADER_STYLE } from '../misc/AcDbConstants.js'
import {
  acdbDrawWithByBlockColor,
  acdbHasInlineByBlockColor
} from '../misc/AcDbInlineByBlockColor.js'
import { acdbDecodeMLeaderStyleRawColor } from '../misc/AcDbMLeaderStyleColorCodec.js'
import { AcDbOsnapMode } from '../misc/AcDbOsnapMode.js'
import { acdbTrackReferenceLayer } from '../misc/AcDbReferenceLayer.js'
import { AcDbRenderingCache } from '../misc/AcDbRenderingCache.js'
import {
  acdbMeasuredBlocks,
  acdbVisitBlock
} from '../misc/AcDbVisitedBlocks.js'
import { AcDbMLeaderObjectContextData } from '../object/AcDbMLeaderObjectContextData.js'
import { AcDbMLeaderStyle } from '../object/AcDbMLeaderStyle.js'
import { AcDbAttribute } from './AcDbAttribute.js'
import { AcDbAttributeDefinition } from './AcDbAttributeDefinition.js'
import { AcDbBlockReference } from './AcDbBlockReference.js'
import { AcDbCircle } from './AcDbCircle.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'
import {
  acdbCreateProperty,
  acdbVector3dProperties
} from './AcDbEntityPropertyHelpers.js'
import { acdbExplodePointPath } from './AcDbExplodeHelpers.js'
import { acdbForEachGripIndex, acdbMoveStretchPointsViaGrips } from './AcDbGripHelpers.js'
import { acdbIntersectPrimitivesFromPointPath } from './AcDbIntersectHelpers.js'
import { AcDbMText } from './AcDbMText.js'
import {
  acdbCollectLineSegmentOsnapPoints,
  acdbPickNearestOsnapPoint
} from './AcDbOsnapHelpers.js'
import { AcDbSolid } from './AcDbSolid.js'
import { AcDbSpline } from './AcDbSpline.js'
import {
  acdbCollectMTextOrientedCorners,
  acdbResolveMTextLayoutMetrics
} from './AcDbTextExtentsHelpers.js'
import {
  acdbTransformNormal,
  acdbTransformVector,
  acdbUniformScaleFactor
} from './AcDbTransformHelpers.js'

/**
 * Defines the type of leader line used by a multileader.
 */
export enum AcDbMLeaderLineType {
  /** The leader line is not displayed. */
  InvisibleLeader = 0,
  /** The leader line is drawn using straight segments. */
  StraightLeader = 1,
  /** The leader line is drawn as a spline. */
  SplineLeader = 2
}

/**
 * Defines the annotation content type used by a multileader.
 */
export enum AcDbMLeaderContentType {
  /** No annotation content. */
  NoneContent = 0,
  /** Block annotation content. */
  BlockContent = 1,
  /** MText annotation content. */
  MTextContent = 2,
  /** Tolerance annotation content. */
  ToleranceContent = 3
}

/**
 * Defines the attachment direction of multileader text.
 */
export enum AcDbMLeaderTextAttachmentDirection {
  /** Text is attached horizontally. */
  Horizontal = 0,
  /** Text is attached vertically. */
  Vertical = 1
}

/**
 * Defines the general direction of a leader branch.
 */
export enum AcDbMLeaderDirectionType {
  /** Direction is not known or not applicable. */
  Unknown = 0,
  /** Leader points to the left of the content. */
  Left = 1,
  /** Leader points to the right of the content. */
  Right = 2,
  /** Leader points above the content. */
  Top = 3,
  /** Leader points below the content. */
  Bottom = 4
}

/**
 * Bits of {@link AcDbMLeader.propertyOverrideFlag} (DXF group 90). A set bit
 * means the entity value wins over its multileader style.
 */
export enum AcDbMLeaderPropertyOverrideFlag {
  /** Leader line type (straight / spline / none). */
  LeaderLineType = 1 << 0,
  /** Leader line color. */
  LeaderLineColor = 1 << 1,
  /** Leader linetype. */
  LeaderLineTypeId = 1 << 2,
  /** Leader lineweight. */
  LeaderLineWeight = 1 << 3,
  /** Landing (dogleg) on/off. */
  DoglegEnabled = 1 << 6,
  /** Landing (dogleg) length. */
  DoglegLength = 1 << 7,
  /** Text color. */
  TextColor = 1 << 15
}

const MLEADER_OVERRIDE_LEADER_LINE_TYPE =
  AcDbMLeaderPropertyOverrideFlag.LeaderLineType
const MLEADER_OVERRIDE_LEADER_LINE_COLOR =
  AcDbMLeaderPropertyOverrideFlag.LeaderLineColor
const MLEADER_OVERRIDE_LEADER_LINE_TYPE_ID =
  AcDbMLeaderPropertyOverrideFlag.LeaderLineTypeId
const MLEADER_OVERRIDE_LEADER_LINE_WEIGHT =
  AcDbMLeaderPropertyOverrideFlag.LeaderLineWeight
const MLEADER_OVERRIDE_DOGLEG_ENABLED =
  AcDbMLeaderPropertyOverrideFlag.DoglegEnabled
const MLEADER_OVERRIDE_DOGLEG_LENGTH =
  AcDbMLeaderPropertyOverrideFlag.DoglegLength
const MLEADER_OVERRIDE_TEXT_COLOR = AcDbMLeaderPropertyOverrideFlag.TextColor

/** Kind of an AutoCAD-style multileader grip. */
type AcDbMLeaderGripKind = 'vertex' | 'landing' | 'doglegEnd' | 'content'

/** One grip exposed by {@link AcDbMLeader.subGetGripPoints}. */
interface AcDbMLeaderGrip {
  kind: AcDbMLeaderGripKind
  point: AcGePoint3d
  leaderIndex: number
  lineIndex: number
  vertexIndex: number
}

/**
 * Vertical placement of MLeader text for an AutoCAD left / right text
 * attachment type (MLEADERSTYLE "Left attachment" / "Right attachment").
 *
 * @param type Attachment type: 0 top of top line, 1 middle of top line,
 *   2 middle of text, 3 middle of bottom line, 4 bottom of bottom line,
 *   5 bottom line underlined, 6 bottom of top line underlined, 7 bottom of
 *   top line, 8 bottom of top line with all text underlined.
 * @param height Text height.
 * @param gap Landing gap.
 * @returns Left-side MText attachment row and the Y offset of the text
 *   location from the landing.
 */
function acdbMLeaderTextVerticalPlacement(
  type: number,
  height: number,
  gap: number
): { row: AcGiMTextAttachmentPoint; offsetY: number } {
  switch (type) {
    case 0:
      return { row: AcGiMTextAttachmentPoint.TopLeft, offsetY: 0 }
    case 2:
      return { row: AcGiMTextAttachmentPoint.MiddleLeft, offsetY: 0 }
    case 3:
      return { row: AcGiMTextAttachmentPoint.BottomLeft, offsetY: -height / 2 }
    case 4:
      return { row: AcGiMTextAttachmentPoint.BottomLeft, offsetY: 0 }
    case 5:
      return { row: AcGiMTextAttachmentPoint.BottomLeft, offsetY: gap }
    case 6:
    case 8:
      return { row: AcGiMTextAttachmentPoint.TopLeft, offsetY: height + gap }
    case 7:
      return { row: AcGiMTextAttachmentPoint.TopLeft, offsetY: height }
    case 1:
    default:
      return { row: AcGiMTextAttachmentPoint.TopLeft, offsetY: height / 2 }
  }
}

/**
 * Represents a leader break segment input using point-like values.
 */
export interface AcDbMLeaderBreakLike {
  index?: number
  start: AcGePoint3dLike
  end: AcGePoint3dLike
}

/**
 * Represents a normalized leader break segment stored with concrete points.
 */
export interface AcDbMLeaderBreak {
  index?: number
  start: AcGePoint3d
  end: AcGePoint3d
}

/**
 * Represents a leader-line input payload before normalization.
 */
export interface AcDbMLeaderLineLike {
  vertices?: AcGePoint3dLike[]
  breakPointIndexes?: number[]
  leaderLineIndex?: number
  breaks?: AcDbMLeaderBreakLike[]
}

/**
 * Represents one normalized leader line.
 */
export interface AcDbMLeaderLine {
  vertices: AcGePoint3d[]
  breakPointIndexes: number[]
  leaderLineIndex?: number
  breaks: AcDbMLeaderBreak[]
}

/**
 * Represents a leader-branch input payload.
 */
export interface AcDbMLeaderLeaderLike {
  lastLeaderLinePoint?: AcGePoint3dLike
  lastLeaderLinePointSet?: boolean
  landingPoint?: AcGePoint3dLike
  doglegVector?: AcGeVector3dLike
  doglegVectorSet?: boolean
  doglegLength?: number
  breaks?: AcDbMLeaderBreakLike[]
  leaderBranchIndex?: number
  directionType?: AcDbMLeaderDirectionType
  leaderLines?: AcDbMLeaderLineLike[]
}

/**
 * Represents one normalized leader branch stored by the entity.
 */
export interface AcDbMLeaderLeader {
  lastLeaderLinePoint?: AcGePoint3d
  lastLeaderLinePointSet?: boolean
  landingPoint?: AcGePoint3d
  doglegVector?: AcGeVector3d
  doglegVectorSet?: boolean
  doglegLength?: number
  breaks: AcDbMLeaderBreak[]
  leaderBranchIndex?: number
  directionType?: AcDbMLeaderDirectionType
  leaderLines: AcDbMLeaderLine[]
}

/**
 * Represents MText content input data for a multileader.
 */
export interface AcDbMLeaderMTextContentLike {
  text: string
  anchorPoint: AcGePoint3dLike
}

/**
 * Represents normalized MText content stored by a multileader.
 */
export interface AcDbMLeaderMTextContent {
  text: string
  anchorPoint: AcGePoint3d
}

/**
 * Represents block content input data for a multileader.
 */
export interface AcDbMLeaderBlockContentLike {
  blockContentId?: string
  blockHandle?: string
  normal?: AcGeVector3dLike
  position?: AcGePoint3dLike
  scale?: AcGeVector3dLike
  rotation?: number
  color?: AcCmColor
  transformationMatrix?: number[]
}

/**
 * Represents normalized block content stored by a multileader.
 */
export interface AcDbMLeaderBlockContent {
  blockContentId?: string
  blockHandle?: string
  normal?: AcGeVector3d
  position?: AcGePoint3d
  scale: AcGeVector3d
  rotation: number
  color?: AcCmColor
  transformationMatrix: number[]
}

/**
 * Represents a handle tied to a specific index in multileader data.
 */
export interface AcDbMLeaderIndexedHandle {
  index: number
  handle?: string
}

/**
 * Represents one block attribute override entry.
 */
export interface AcDbMLeaderBlockAttribute {
  id?: string
  index?: number
  width?: number
  text?: string
}

/**
 * Represents a multileader entity.
 *
 * A multileader contains one or more leader branches, each of which can contain
 * one or more leader lines, plus optional MText or block content.
 */
export class AcDbMLeader extends AcDbEntity {
  /** The entity type name. */
  static override typeName: string = 'MLeader'

  /**
   * Gets the DXF type name used when exporting this entity.
   */
  override get dxfTypeName() {
    return 'MULTILEADER'
  }

  private _leaders: AcDbMLeaderLeader[]
  private _leaderLineType: AcDbMLeaderLineType
  private _contentType: AcDbMLeaderContentType
  private _doglegEnabled: boolean
  private _doglegLength: number
  private _landingPoint?: AcGePoint3d
  private _doglegVector: AcGeVector3d
  private _normal: AcGeVector3d
  private _mleaderStyleId: string
  private _mtextContent?: AcDbMLeaderMTextContent
  private _textHeight: number
  private _textWidth: number
  private _textRotation: number
  private _textDirection: AcGeVector3d
  private _textStyleName: string
  private _textAttachmentPoint: AcGiMTextAttachmentPoint
  private _textDrawingDirection: AcGiMTextFlowDirection
  private _textLineSpacingFactor: number
  private _textAttachmentDirection: AcDbMLeaderTextAttachmentDirection
  private _blockContent?: AcDbMLeaderBlockContent
  private _version?: number
  private _leaderStyleId?: string
  private _propertyOverrideFlag?: number
  private _leaderLineColor?: AcCmColor
  private _leaderLineTypeId?: string
  private _leaderLineWeight?: number
  private _landingEnabled?: boolean
  private _arrowheadId?: string
  private _arrowheadSize?: number
  private _textStyleId?: string
  private _textLeftAttachmentType?: number
  private _textRightAttachmentType?: number
  private _textAngleType?: number
  private _textAlignmentType?: number
  private _textColor?: AcCmColor
  private _textFrameEnabled?: boolean
  private _landingGap?: number
  private _textAttachment?: number
  private _textFlowDirection?: number
  private _blockContentId?: string
  private _blockContentColor?: AcCmColor
  private _blockContentScale?: AcGeVector3d
  private _blockContentRotation?: number
  private _blockContentConnectionType?: number
  private _annotativeScaleEnabled?: boolean
  private _arrowheadOverrides: AcDbMLeaderIndexedHandle[]
  private _blockAttributes: AcDbMLeaderBlockAttribute[]
  private _textDirectionNegative?: boolean
  private _textAlignInIPE?: number
  private _bottomTextAttachmentDirection?: number
  private _topTextAttachmentDirection?: number
  private _contentScale?: number
  private _contentBasePosition?: AcGePoint3d
  private _textAnchor?: AcGePoint3d
  private _textLineSpacingStyle?: number
  private _textBackgroundColor?: AcCmColor
  private _textBackgroundScaleFactor?: number
  private _textBackgroundTransparency?: number
  private _textBackgroundColorOn?: boolean
  private _textFillOn?: boolean
  private _textColumnType?: number
  private _textUseAutoHeight?: boolean
  private _textColumnWidth?: number
  private _textColumnGutterWidth?: number
  private _textColumnFlowReversed?: boolean
  private _textColumnHeight?: number
  private _textUseWordBreak?: boolean
  private _hasMText?: boolean
  private _hasBlock?: boolean
  private _planeOrigin?: AcGePoint3d
  private _planeXAxisDirection?: AcGeVector3d
  private _planeYAxisDirection?: AcGeVector3d
  private _planeNormalReversed?: boolean
  /** Transient presentation used while `subWorldDraw` is in progress. */
  private _drawPresentation?: {
    textHeight: number
    arrowheadSize: number
    textAnchor?: AcGePoint3d
    preferred?: AcDbAnnotationScaleContext
    annotationScale?: AcDbAnnotationScaleDrawInfo
  }
  /**
   * Creates an empty multileader entity with default style-related state.
   *
   * @remarks
   * Initializes geometry, text, and block-related members to defaults that
   * are compatible with common MLEADER behavior.
   */
  constructor() {
    super()
    this._leaders = []
    this._leaderLineType = AcDbMLeaderLineType.StraightLeader
    this._contentType = AcDbMLeaderContentType.NoneContent
    this._doglegEnabled = false
    this._doglegLength = 0
    this._doglegVector = new AcGeVector3d(1, 0, 0)
    this._normal = new AcGeVector3d(0, 0, 1)
    this._mleaderStyleId = ''
    this._textHeight = 2.5
    this._textWidth = 0
    this._textRotation = 0
    this._textDirection = new AcGeVector3d(1, 0, 0)
    this._textStyleName = ''
    this._textAttachmentPoint = AcGiMTextAttachmentPoint.MiddleLeft
    this._textDrawingDirection = AcGiMTextFlowDirection.LEFT_TO_RIGHT
    this._textLineSpacingFactor = 1
    this._textAttachmentDirection =
      AcDbMLeaderTextAttachmentDirection.Horizontal
    this._arrowheadOverrides = []
    this._blockAttributes = []
  }

  /**
   * Gets a deep-cloned collection of all leader branches.
   */

  get leaders() {
    return this._leaders.map(leader => this.cloneLeader(leader))
  }

  /**
   * Gets the current number of leader branches.
   */

  get numberOfLeaders() {
    return this._leaders.length
  }

  /**
   * Gets the leader line type.
   */

  get leaderLineType() {
    return this._leaderLineType
  }
  set leaderLineType(value: AcDbMLeaderLineType) {
    this._leaderLineType = value
  }

  /**
   * Gets the content type.
   */

  get contentType() {
    return this._contentType
  }
  set contentType(value: AcDbMLeaderContentType) {
    this._contentType = value
  }

  /**
   * Gets the dogleg enabled.
   */

  get doglegEnabled() {
    return this._doglegEnabled
  }
  set doglegEnabled(value: boolean) {
    this._doglegEnabled = value
  }

  /**
   * Gets the dogleg length.
   */

  get doglegLength() {
    return this._doglegLength
  }
  set doglegLength(value: number) {
    this._doglegLength = value
  }

  /**
   * Gets the dogleg vector.
   */

  get doglegVector() {
    return this._doglegVector
  }
  set doglegVector(value: AcGeVector3dLike) {
    this._doglegVector.copy(value)
  }

  /**
   * Gets the landing point.
   */

  get landingPoint() {
    return this._landingPoint
  }
  set landingPoint(value: AcGePoint3dLike | undefined) {
    this._landingPoint = value ? this.createPoint(value) : undefined
  }

  /**
   * Gets the normal.
   */

  get normal() {
    return this._normal
  }
  set normal(value: AcGeVector3dLike) {
    this._normal.copy(value)
  }

  /**
   * Gets the mleader style id.
   */

  get mleaderStyleId() {
    return this._mleaderStyleId
  }
  set mleaderStyleId(value: string) {
    this._mleaderStyleId = value
  }

  /**
   * Gets or sets the serialized MLeader version code.
   *
   * This value mirrors DXF/internal version metadata and is used to keep
   * compatibility with files saved from different AutoCAD generations.
   */
  get version() {
    return this._version
  }
  set version(value: number | undefined) {
    this._version = value
  }

  /**
   * Gets or sets the MLeader style handle override stored on the entity.
   *
   * When provided, this value is typically used as a fallback in addition to
   * `mleaderStyleId` during style resolution.
   */
  get leaderStyleId() {
    return this._leaderStyleId
  }
  set leaderStyleId(value: string | undefined) {
    this._leaderStyleId = value
  }

  /**
   * Gets or sets the property-override bit flag.
   *
   * The flag indicates which visual/behavioral properties are overridden at the
   * entity level instead of inherited from the referenced MLeader style.
   */
  get propertyOverrideFlag() {
    return this._propertyOverrideFlag
  }
  set propertyOverrideFlag(value: number | undefined) {
    this._propertyOverrideFlag = value
  }

  /**
   * Gets or sets the explicit leader line color override.
   */
  get leaderLineColor() {
    return this._leaderLineColor
  }
  set leaderLineColor(value: AcCmColor | undefined) {
    this._leaderLineColor = value?.clone()
  }

  /**
   * Gets or sets the leader line type handle override.
   */
  get leaderLineTypeId() {
    return this._leaderLineTypeId
  }
  set leaderLineTypeId(value: string | undefined) {
    this._leaderLineTypeId = value
  }

  /**
   * Gets or sets the lineweight override for leader segments.
   */
  get leaderLineWeight() {
    return this._leaderLineWeight
  }
  set leaderLineWeight(value: number | undefined) {
    this._leaderLineWeight = value
  }

  /**
   * Gets or sets whether leader landings are enabled.
   */
  get landingEnabled() {
    return this._landingEnabled
  }
  set landingEnabled(value: boolean | undefined) {
    this._landingEnabled = value
  }

  /**
   * Gets or sets the arrowhead block handle/name override.
   */
  get arrowheadId() {
    return this._arrowheadId
  }
  set arrowheadId(value: string | undefined) {
    this._arrowheadId = value
  }

  /**
   * Gets or sets the arrowhead size override in drawing units.
   */
  get arrowheadSize() {
    return this._arrowheadSize
  }
  set arrowheadSize(value: number | undefined) {
    this._arrowheadSize = value
  }

  /**
   * Gets or sets the text style handle override for MText content.
   */
  get textStyleId() {
    return this._textStyleId
  }
  set textStyleId(value: string | undefined) {
    this._textStyleId = value
  }

  /**
   * Gets or sets left-side text attachment behavior code.
   */
  get textLeftAttachmentType() {
    return this._textLeftAttachmentType
  }
  set textLeftAttachmentType(value: number | undefined) {
    this._textLeftAttachmentType = value
  }

  /**
   * Gets or sets right-side text attachment behavior code.
   */
  get textRightAttachmentType() {
    return this._textRightAttachmentType
  }
  set textRightAttachmentType(value: number | undefined) {
    this._textRightAttachmentType = value
  }

  /**
   * Gets or sets the text angle type code controlling rotation strategy.
   */
  get textAngleType() {
    return this._textAngleType
  }
  set textAngleType(value: number | undefined) {
    this._textAngleType = value
  }

  /**
   * Gets or sets the text alignment type code.
   */
  get textAlignmentType() {
    return this._textAlignmentType
  }
  set textAlignmentType(value: number | undefined) {
    this._textAlignmentType = value
  }

  /**
   * Gets or sets the MText color override.
   */
  get textColor() {
    return this._textColor
  }
  set textColor(value: AcCmColor | undefined) {
    this._textColor = value?.clone()
  }

  /**
   * Gets or sets whether a text frame (border) is enabled.
   */
  get textFrameEnabled() {
    return this._textFrameEnabled
  }
  set textFrameEnabled(value: boolean | undefined) {
    this._textFrameEnabled = value
  }

  /**
   * Gets or sets the gap distance between landing and annotation content.
   */
  get landingGap() {
    return this._landingGap
  }
  set landingGap(value: number | undefined) {
    this._landingGap = value
  }

  /**
   * Gets or sets the legacy text attachment value used in some DXF variants.
   */
  get textAttachment() {
    return this._textAttachment
  }
  set textAttachment(value: number | undefined) {
    this._textAttachment = value
  }

  /**
   * Gets or sets the text flow direction override code.
   */
  get textFlowDirection() {
    return this._textFlowDirection
  }
  set textFlowDirection(value: number | undefined) {
    this._textFlowDirection = value
  }

  /**
   * Gets or sets the referenced block content id/handle for block-based content.
   */
  get blockContentId() {
    return this._blockContentId
  }
  set blockContentId(value: string | undefined) {
    this._blockContentId = value
  }

  /**
   * Gets or sets the block content color override.
   */
  get blockContentColor() {
    return this._blockContentColor
  }
  set blockContentColor(value: AcCmColor | undefined) {
    this._blockContentColor = value?.clone()
  }

  /**
   * Gets or sets the block content scale vector override.
   */
  get blockContentScale() {
    return this._blockContentScale
  }
  set blockContentScale(value: AcGeVector3d | undefined) {
    this._blockContentScale = value
  }

  /**
   * Gets or sets the block content rotation override in radians.
   */
  get blockContentRotation() {
    return this._blockContentRotation
  }
  set blockContentRotation(value: number | undefined) {
    this._blockContentRotation = value
  }

  /**
   * Gets or sets the block content connection type code.
   */
  get blockContentConnectionType() {
    return this._blockContentConnectionType
  }
  set blockContentConnectionType(value: number | undefined) {
    this._blockContentConnectionType = value
  }

  /**
   * Gets or sets whether annotative scaling is enabled for this entity.
   */
  get annotativeScaleEnabled() {
    return this._annotativeScaleEnabled
  }
  set annotativeScaleEnabled(value: boolean | undefined) {
    this._annotativeScaleEnabled = value
  }

  /**
   * Whether this multileader is annotative (XDATA/contexts or scale-enabled flag).
   */
  get annotative() {
    return this._annotativeScaleEnabled === true || acdbGetAnnotative(this)
  }
  set annotative(value: boolean) {
    this._annotativeScaleEnabled = value
    acdbSetAnnotative(this, value)
  }

  /**
   * Gets or sets per-index arrowhead overrides.
   *
   * Each entry maps a branch/line index to a specific arrowhead handle.
   */
  get arrowheadOverrides() {
    return this._arrowheadOverrides
  }
  set arrowheadOverrides(value: AcDbMLeaderIndexedHandle[]) {
    this._arrowheadOverrides = value
  }

  /**
   * Gets or sets block attribute override values used by block content.
   */
  get blockAttributes() {
    return this._blockAttributes
  }
  set blockAttributes(value: AcDbMLeaderBlockAttribute[]) {
    this._blockAttributes = value
  }

  /**
   * Gets or sets whether text direction is treated as negative.
   */
  get textDirectionNegative() {
    return this._textDirectionNegative
  }
  set textDirectionNegative(value: boolean | undefined) {
    this._textDirectionNegative = value
  }

  /**
   * Gets or sets the in-place editor text alignment code.
   */
  get textAlignInIPE() {
    return this._textAlignInIPE
  }
  set textAlignInIPE(value: number | undefined) {
    this._textAlignInIPE = value
  }

  /**
   * Gets or sets bottom attachment direction code for vertical text behavior.
   */
  get bottomTextAttachmentDirection() {
    return this._bottomTextAttachmentDirection
  }
  set bottomTextAttachmentDirection(value: number | undefined) {
    this._bottomTextAttachmentDirection = value
  }

  /**
   * Gets or sets top attachment direction code for vertical text behavior.
   */
  get topTextAttachmentDirection() {
    return this._topTextAttachmentDirection
  }
  set topTextAttachmentDirection(value: number | undefined) {
    this._topTextAttachmentDirection = value
  }

  /**
   * Gets or sets the overall content scale override.
   */
  get contentScale() {
    return this._contentScale
  }
  set contentScale(value: number | undefined) {
    this._contentScale = value
  }

  /**
   * Gets or sets the base insertion position of annotation content.
   */
  get contentBasePosition() {
    return this._contentBasePosition
  }
  set contentBasePosition(value: AcGePoint3d | undefined) {
    this._contentBasePosition = value
  }

  /**
   * Gets or sets the explicit text anchor position.
   */
  get textAnchor() {
    return this._textAnchor
  }
  set textAnchor(value: AcGePoint3d | undefined) {
    this._textAnchor = value
  }

  /**
   * Gets or sets the text line spacing style code for column/text layout.
   */
  get textLineSpacingStyle() {
    return this._textLineSpacingStyle
  }
  set textLineSpacingStyle(value: number | undefined) {
    this._textLineSpacingStyle = value
  }

  /**
   * Gets or sets text background color override.
   */
  get textBackgroundColor() {
    return this._textBackgroundColor
  }
  set textBackgroundColor(value: AcCmColor | undefined) {
    this._textBackgroundColor = value?.clone()
  }

  /**
   * Gets or sets background-mask scale factor around text.
   */
  get textBackgroundScaleFactor() {
    return this._textBackgroundScaleFactor
  }
  set textBackgroundScaleFactor(value: number | undefined) {
    this._textBackgroundScaleFactor = value
  }

  /**
   * Gets or sets text background transparency value.
   */
  get textBackgroundTransparency() {
    return this._textBackgroundTransparency
  }
  set textBackgroundTransparency(value: number | undefined) {
    this._textBackgroundTransparency = value
  }

  /**
   * Gets or sets whether explicit background color masking is enabled.
   */
  get textBackgroundColorOn() {
    return this._textBackgroundColorOn
  }
  set textBackgroundColorOn(value: boolean | undefined) {
    this._textBackgroundColorOn = value
  }

  /**
   * Gets or sets whether text fill/mask is enabled.
   */
  get textFillOn() {
    return this._textFillOn
  }
  set textFillOn(value: boolean | undefined) {
    this._textFillOn = value
  }

  /**
   * Gets or sets the text column layout type code.
   */
  get textColumnType() {
    return this._textColumnType
  }
  set textColumnType(value: number | undefined) {
    this._textColumnType = value
  }

  /**
   * Gets or sets whether text column height is auto-managed.
   */
  get textUseAutoHeight() {
    return this._textUseAutoHeight
  }
  set textUseAutoHeight(value: boolean | undefined) {
    this._textUseAutoHeight = value
  }

  /**
   * Gets or sets the fixed width for text columns.
   */
  get textColumnWidth() {
    return this._textColumnWidth
  }
  set textColumnWidth(value: number | undefined) {
    this._textColumnWidth = value
  }

  /**
   * Gets or sets the gutter width between text columns.
   */
  get textColumnGutterWidth() {
    return this._textColumnGutterWidth
  }
  set textColumnGutterWidth(value: number | undefined) {
    this._textColumnGutterWidth = value
  }

  /**
   * Gets or sets whether text columns flow in reverse order.
   */
  get textColumnFlowReversed() {
    return this._textColumnFlowReversed
  }
  set textColumnFlowReversed(value: boolean | undefined) {
    this._textColumnFlowReversed = value
  }

  /**
   * Gets or sets the explicit text column height.
   */
  get textColumnHeight() {
    return this._textColumnHeight
  }
  set textColumnHeight(value: number | undefined) {
    this._textColumnHeight = value
  }

  /**
   * Gets or sets whether word breaking is enabled in column layout.
   */
  get textUseWordBreak() {
    return this._textUseWordBreak
  }
  set textUseWordBreak(value: boolean | undefined) {
    this._textUseWordBreak = value
  }

  /**
   * Gets or sets whether MText content exists in the serialized payload.
   */
  get hasMText() {
    return this._hasMText
  }
  set hasMText(value: boolean | undefined) {
    this._hasMText = value
  }

  /**
   * Gets or sets whether block content exists in the serialized payload.
   */
  get hasBlock() {
    return this._hasBlock
  }
  set hasBlock(value: boolean | undefined) {
    this._hasBlock = value
  }

  /**
   * Gets or sets the origin of the MLeader plane definition.
   */
  get planeOrigin() {
    return this._planeOrigin
  }
  set planeOrigin(value: AcGePoint3d | undefined) {
    this._planeOrigin = value
  }

  /**
   * Gets or sets the X-axis direction vector of the MLeader plane.
   */
  get planeXAxisDirection() {
    return this._planeXAxisDirection
  }
  set planeXAxisDirection(value: AcGeVector3d | undefined) {
    this._planeXAxisDirection = value
  }

  /**
   * Gets or sets the Y-axis direction vector of the MLeader plane.
   */
  get planeYAxisDirection() {
    return this._planeYAxisDirection
  }
  set planeYAxisDirection(value: AcGeVector3d | undefined) {
    this._planeYAxisDirection = value
  }

  /**
   * Gets or sets whether the MLeader plane normal is reversed.
   */
  get planeNormalReversed() {
    return this._planeNormalReversed
  }
  set planeNormalReversed(value: boolean | undefined) {
    this._planeNormalReversed = value
  }

  /**
   * Gets the alias of `leaders`.
   */

  get leaderSections() {
    return this.leaders
  }

  /**
   * Gets the alias of `blockContent`.
   */

  get blockContentData() {
    return this.blockContent
  }

  /**
   * Gets the MText content payload if present.
   */

  get mtextContent() {
    return this._mtextContent
      ? {
          text: this._mtextContent.text,
          anchorPoint: this._mtextContent.anchorPoint.clone()
        }
      : undefined
  }
  set mtextContent(value: AcDbMLeaderMTextContentLike | undefined) {
    if (!value) {
      this._mtextContent = undefined
      if (this._contentType === AcDbMLeaderContentType.MTextContent) {
        this._contentType = AcDbMLeaderContentType.NoneContent
      }
      return
    }
    this._mtextContent = {
      text: value.text,
      anchorPoint: this.createPoint(value.anchorPoint)
    }
    this._contentType = AcDbMLeaderContentType.MTextContent
  }

  /**
   * Gets the displayed MText string content.
   */

  get contents() {
    return this._mtextContent?.text ?? ''
  }
  set contents(value: string) {
    if (!this._mtextContent) {
      this._mtextContent = {
        text: value,
        anchorPoint: new AcGePoint3d()
      }
    } else {
      this._mtextContent.text = value
    }
    this._contentType = AcDbMLeaderContentType.MTextContent
  }

  /**
   * Gets the MText anchor point.
   */

  get textLocation() {
    return this._mtextContent?.anchorPoint
  }
  set textLocation(value: AcGePoint3dLike | undefined) {
    if (!value) {
      this._mtextContent = undefined
      return
    }
    if (!this._mtextContent) {
      this._mtextContent = {
        text: '',
        anchorPoint: this.createPoint(value)
      }
    } else {
      this._mtextContent.anchorPoint.copy(value)
    }
    this._contentType = AcDbMLeaderContentType.MTextContent
  }

  /**
   * Gets the text height.
   */

  get textHeight() {
    return this._textHeight
  }
  set textHeight(value: number) {
    this._textHeight = value
  }

  /**
   * Gets the text width.
   */

  get textWidth() {
    return this._textWidth
  }
  set textWidth(value: number) {
    this._textWidth = value
  }

  /**
   * Gets the text rotation.
   */

  get textRotation() {
    return this._textRotation
  }
  set textRotation(value: number) {
    this._textRotation = value
  }

  /**
   * Gets the text direction.
   */

  get textDirection() {
    return this._textDirection
  }
  set textDirection(value: AcGeVector3dLike) {
    this._textDirection.copy(value)
  }

  /**
   * Gets the text style name.
   */

  get textStyleName() {
    return this._textStyleName
  }
  set textStyleName(value: string) {
    this._textStyleName = value
  }

  /**
   * Gets the text attachment point.
   */

  get textAttachmentPoint() {
    return this._textAttachmentPoint
  }
  set textAttachmentPoint(value: AcGiMTextAttachmentPoint) {
    this._textAttachmentPoint = value
  }

  /**
   * Gets the text drawing direction.
   */

  get textDrawingDirection() {
    return this._textDrawingDirection
  }
  set textDrawingDirection(value: AcGiMTextFlowDirection) {
    this._textDrawingDirection = value
  }

  /**
   * Gets the text line spacing factor.
   */

  get textLineSpacingFactor() {
    return this._textLineSpacingFactor
  }
  set textLineSpacingFactor(value: number) {
    this._textLineSpacingFactor = value
  }

  /**
   * Gets the text attachment direction.
   */

  get textAttachmentDirection() {
    return this._textAttachmentDirection
  }
  set textAttachmentDirection(value: AcDbMLeaderTextAttachmentDirection) {
    this._textAttachmentDirection = value
  }

  /**
   * Gets the block content.
   */

  get blockContent() {
    return this._blockContent
      ? {
          blockContentId: this._blockContent.blockContentId,
          blockHandle: this._blockContent.blockHandle,
          normal: this._blockContent.normal?.clone(),
          position: this._blockContent.position?.clone(),
          scale: this._blockContent.scale.clone(),
          rotation: this._blockContent.rotation,
          color: this._blockContent.color?.clone(),
          transformationMatrix: [...this._blockContent.transformationMatrix]
        }
      : undefined
  }
  set blockContent(value: AcDbMLeaderBlockContentLike | undefined) {
    if (!value) {
      this._blockContent = undefined
      if (this._contentType === AcDbMLeaderContentType.BlockContent) {
        this._contentType = AcDbMLeaderContentType.NoneContent
      }
      return
    }
    this._blockContent = {
      blockContentId: value.blockContentId ?? value.blockHandle,
      blockHandle: value.blockHandle,
      normal: value.normal ? new AcGeVector3d(value.normal) : undefined,
      position: value.position ? this.createPoint(value.position) : undefined,
      scale: new AcGeVector3d(value.scale ?? { x: 1, y: 1, z: 1 }),
      rotation: value.rotation ?? 0,
      color: value.color?.clone(),
      transformationMatrix: value.transformationMatrix
        ? [...value.transformationMatrix]
        : []
    }
    this.blockContentId = this._blockContent.blockContentId
    this._contentType = AcDbMLeaderContentType.BlockContent
  }

  /**
   * Adds a leader branch and returns its index.
   *
   * @param leader Optional leader payload used to initialize branch data.
   * @returns Index of the newly added leader branch.
   */
  addLeader(leader: AcDbMLeaderLeaderLike = {}) {
    const dbLeader: AcDbMLeaderLeader = {
      lastLeaderLinePoint: leader.lastLeaderLinePoint
        ? this.createPoint(leader.lastLeaderLinePoint)
        : undefined,
      lastLeaderLinePointSet: leader.lastLeaderLinePointSet,
      landingPoint: leader.landingPoint
        ? this.createPoint(leader.landingPoint)
        : undefined,
      doglegVector: leader.doglegVector
        ? new AcGeVector3d(leader.doglegVector)
        : undefined,
      doglegVectorSet: leader.doglegVectorSet,
      doglegLength: leader.doglegLength,
      breaks:
        leader.breaks?.map(item => ({
          index: item.index,
          start: this.createPoint(item.start),
          end: this.createPoint(item.end)
        })) ?? [],
      leaderBranchIndex: leader.leaderBranchIndex,
      directionType: leader.directionType,
      leaderLines: []
    }
    leader.leaderLines?.forEach(line => {
      dbLeader.leaderLines.push(this.createLeaderLine(line))
    })
    this._leaders.push(dbLeader)
    return this._leaders.length - 1
  }

  /**
   * Removes a leader branch.
   *
   * @param leaderIndex Zero-based index of the leader branch to remove.
   * @returns The current entity instance for chaining.
   */
  removeLeader(leaderIndex: number) {
    this.checkLeaderIndex(leaderIndex)
    this._leaders.splice(leaderIndex, 1)
    return this
  }

  /**
   * Adds a leader line to a leader branch and returns the line index.
   *
   * @param leaderIndex Index of the target leader branch.
   * @param vertices Optional initial vertices for the leader line.
   * @returns Index of the newly added leader line.
   */
  addLeaderLine(leaderIndex: number, vertices: AcGePoint3dLike[] = []): number {
    this.checkLeaderIndex(leaderIndex)
    this._leaders[leaderIndex].leaderLines.push(
      this.createLeaderLine({ vertices })
    )
    return this._leaders[leaderIndex].leaderLines.length - 1
  }

  /**
   * Appends a vertex to one leader line.
   *
   * @param leaderIndex Index of the target leader branch.
   * @param leaderLineIndex Index of the target leader line.
   * @param point Vertex to append.
   * @returns The current entity instance for chaining.
   */
  appendVertex(
    leaderIndex: number,
    leaderLineIndex: number,
    point: AcGePoint3dLike
  ) {
    this.getMutableLeaderLine(leaderIndex, leaderLineIndex).vertices.push(
      this.createPoint(point)
    )
    return this
  }

  /**
   * Replaces the vertices of one leader line.
   *
   * @param leaderIndex Index of the target leader branch.
   * @param leaderLineIndex Index of the target leader line.
   * @param vertices New vertex sequence.
   * @returns The current entity instance for chaining.
   */
  setLeaderLineVertices(
    leaderIndex: number,
    leaderLineIndex: number,
    vertices: AcGePoint3dLike[]
  ) {
    this.getMutableLeaderLine(leaderIndex, leaderLineIndex).vertices =
      vertices.map(point => this.createPoint(point))
    return this
  }

  /**
   * Gets cloned vertices from the specified leader line.
   *
   * @param leaderIndex Index of the leader branch.
   * @param leaderLineIndex Index of the leader line in the branch.
   * @returns A cloned vertex list so callers cannot mutate internal state.
   */
  getLeaderLineVertices(leaderIndex: number, leaderLineIndex: number) {
    return this.getMutableLeaderLine(leaderIndex, leaderLineIndex).vertices.map(
      point => point.clone()
    )
  }

  /**
   * Adds a break segment to a specific leader line.
   *
   * @param leaderIndex Index of the leader branch.
   * @param leaderLineIndex Index of the leader line.
   * @param start Break start point.
   * @param end Break end point.
   * @returns The current entity instance for chaining.
   */
  addBreak(
    leaderIndex: number,
    leaderLineIndex: number,
    start: AcGePoint3dLike,
    end: AcGePoint3dLike
  ) {
    this.getMutableLeaderLine(leaderIndex, leaderLineIndex).breaks.push({
      start: this.createPoint(start),
      end: this.createPoint(end)
    })
    return this
  }

  /**
   * Sets the landing point for one leader branch.
   *
   * @param leaderIndex Index of the leader branch.
   * @param point New landing point, or `undefined` to clear it.
   * @returns The current entity instance for chaining.
   */
  setLandingPoint(leaderIndex: number, point: AcGePoint3dLike | undefined) {
    this.checkLeaderIndex(leaderIndex)
    this._leaders[leaderIndex].landingPoint = point
      ? this.createPoint(point)
      : undefined
    return this
  }

  /**
   * Sets the dogleg direction for one leader branch.
   *
   * @param leaderIndex Index of the leader branch.
   * @param vector New dogleg direction vector.
   * @returns The current entity instance for chaining.
   */
  setDoglegDirection(leaderIndex: number, vector: AcGeVector3dLike) {
    this.checkLeaderIndex(leaderIndex)
    this._leaders[leaderIndex].doglegVector = new AcGeVector3d(vector)
    return this
  }

  /**
   * Sets the dogleg length for one leader branch.
   *
   * @param leaderIndex Index of the leader branch.
   * @param length New dogleg length, or `undefined` to clear the override.
   * @returns The current entity instance for chaining.
   */
  setDoglegLength(leaderIndex: number, length: number | undefined) {
    this.checkLeaderIndex(leaderIndex)
    this._leaders[leaderIndex].doglegLength = length
    return this
  }

  /**
   * Applies a multileader style the way AutoCAD does for a new MLEADER: the
   * entity references the style and receives its sizes (scaled by the
   * style's overall scale, or by `annotationScale` for annotative styles),
   * landing, leader type, text style and text attachment settings.
   *
   * @param style Multileader style to apply.
   * @param annotationScale Current annotation scale factor (drawing units per
   *   paper unit, e.g. `50` for CANNOSCALE `1:50`); only used when the style
   *   is annotative.
   * @returns The current entity instance for chaining.
   */
  applyMLeaderStyle(style: AcDbMLeaderStyle, annotationScale = 1) {
    const scale = style.annotative
      ? annotationScale > 0
        ? annotationScale
        : 1
      : style.scale > 0
        ? style.scale
        : 1
    if (style.objectId) this.mleaderStyleId = style.objectId
    // Stamp scaled landing size/enable onto the entity and mark those bits as
    // overrides so resolvers use them. With flag 0, getResolvedDoglegLength
    // would prefer the unscaled style length, and getResolvedDoglegEnabled
    // would follow style.doglegEnabled (enableDogleg only, ignoring
    // enableLanding). Everything else not stored below still follows the style.
    this.leaderLineType = style.leaderLineType as AcDbMLeaderLineType
    this.doglegEnabled = style.enableLanding && style.enableDogleg
    this.doglegLength = style.doglegLength * scale
    this.propertyOverrideFlag =
      AcDbMLeaderPropertyOverrideFlag.DoglegEnabled |
      AcDbMLeaderPropertyOverrideFlag.DoglegLength
    this.landingGap = style.landingGap * scale
    this.arrowheadSize = style.arrowSize * scale
    this.textHeight = style.textHeight * scale
    this.contentScale = scale
    this.textStyleId = style.textStyleId
    this.textLeftAttachmentType = style.textLeftAttachmentType
    this.textRightAttachmentType = style.textRightAttachmentType
    this.textAttachmentDirection =
      style.textAttachmentDirection as AcDbMLeaderTextAttachmentDirection
    this.textAngleType = style.textAngleType
    this.textAlignmentType = style.textAlignmentType
    this.textFrameEnabled = style.enableFrameText
    if (style.annotative) this.annotative = true
    return this
  }

  /**
   * Places the content next to a landing like AutoCAD: MText is attached by
   * its left side when the landing points right (by its right side
   * otherwise), one landing gap past the landing end, at the height given by
   * the left / right text attachment type. Block content is inserted at the
   * landing end. Also stores the landing end as
   * {@link contentBasePosition}.
   *
   * @param leaderIndex Branch whose landing the content attaches to.
   * @returns The current entity instance for chaining.
   */
  attachContentToLanding(leaderIndex = 0) {
    const leader = this._leaders[leaderIndex]
    const connection = leader
      ? this.getLeaderConnectionPoint(leader)
      : this._landingPoint
    if (!connection) return this
    const unit = leader
      ? this.getLandingDirection(leader)
      : this._doglegVector.lengthSq() > 0
        ? this._doglegVector.clone().normalize()
        : undefined
    if (!unit) return this

    const length = this.getResolvedDoglegEnabled()
      ? (leader?.doglegLength ?? this.getResolvedDoglegLength() ?? 0)
      : 0
    const end = connection.clone().add(unit.clone().multiplyScalar(length))
    this.contentBasePosition = end.clone()

    if (this._contentType === AcDbMLeaderContentType.BlockContent) {
      if (this._blockContent) {
        const old = this._blockContent.position?.clone() ?? new AcGePoint3d(end)
        this.translateContent(
          new AcGeVector3d().subVectors(end, old),
          new Set([this.contentBasePosition])
        )
        if (!this._blockContent.position) {
          this._blockContent.position = end.clone()
        }
      }
      return this
    }
    if (!this._mtextContent) return this

    const style = this.getMLeaderStyle()
    const gap = this.landingGap ?? style?.landingGap ?? 0
    const height = this.getBaseTextHeight()
    const anchor = end.clone()
    if (Math.abs(unit.x) >= Math.abs(unit.y)) {
      const side = unit.x >= 0 ? 1 : -1
      const type =
        side > 0
          ? (this.textLeftAttachmentType ?? style?.textLeftAttachmentType)
          : (this.textRightAttachmentType ?? style?.textRightAttachmentType)
      const { row, offsetY } = acdbMLeaderTextVerticalPlacement(
        type ?? 1,
        height,
        gap
      )
      anchor.x += side * gap
      anchor.y += offsetY
      this.textAttachmentPoint = (row +
        (side > 0 ? 0 : 2)) as AcGiMTextAttachmentPoint
    } else {
      // Vertical landing: text sits centered above or below its end.
      const side = unit.y >= 0 ? 1 : -1
      anchor.y += side * gap
      this.textAttachmentPoint =
        side > 0
          ? AcGiMTextAttachmentPoint.BottomCenter
          : AcGiMTextAttachmentPoint.TopCenter
    }
    this._mtextContent.anchorPoint.copy(anchor)
    if (this.textAnchor) this.textAnchor.copy(anchor)
    return this
  }

  /**
   * Adds a leader line whose arrowhead is at `point`, like AutoCAD's
   * `AcDbMLeader::addLeaderLine(point)` and MLEADEREDIT *Add leader*: the
   * line joins the existing landing on the side of the content facing
   * `point`; when no landing faces it, a new landing is created on that side
   * of the content (one landing gap past its far edge).
   *
   * @param point Arrowhead location of the new leader line.
   * @returns Indices of the branch and of the new line in that branch.
   */
  addLeaderLineAtPoint(point: AcGePoint3dLike): {
    leaderIndex: number
    leaderLineIndex: number
  } {
    const tip = this.createPoint(point)
    const center = this.getContentCenter()

    // 1. An existing landing facing the new arrowhead.
    let bestIndex = -1
    let bestDistance = Number.POSITIVE_INFINITY
    this._leaders.forEach((leader, index) => {
      const connection = this.getLeaderConnectionPoint(leader)
      const unit = this.getLandingDirection(leader)
      if (!connection || !unit) return
      const reference = center ?? connection
      const facing =
        unit.dot(new AcGeVector3d().subVectors(tip, reference)) < 0 || !center
      if (!facing) return
      const distance = connection.distanceTo(tip)
      if (distance < bestDistance) {
        bestDistance = distance
        bestIndex = index
      }
    })
    if (bestIndex >= 0) {
      const lineIndex = this.addLeaderLine(bestIndex, [tip])
      return { leaderIndex: bestIndex, leaderLineIndex: lineIndex }
    }

    // 2. New landing on the other side of the content.
    const reference = this._leaders.find(
      leader =>
        this.getLeaderConnectionPoint(leader) &&
        this.getLandingDirection(leader)
    )
    if (!reference) {
      const anchor =
        this.contentBasePosition ?? this.getContentGripPoint() ?? tip
      const leaderIndex = this.addLeader({
        lastLeaderLinePoint: anchor,
        lastLeaderLinePointSet: true,
        doglegVector: { x: tip.x <= anchor.x ? 1 : -1, y: 0, z: 0 },
        doglegVectorSet: true,
        doglegLength: 0,
        leaderLines: [{ vertices: [tip] }]
      })
      return { leaderIndex, leaderLineIndex: 0 }
    }

    const connection = this.getLeaderConnectionPoint(reference)!
    const unit = this.getLandingDirection(reference)!
    const dogleg = this.getDoglegPoints(reference)
    const end = dogleg ? dogleg[1].clone() : connection.clone()
    const length = dogleg ? dogleg[0].distanceTo(dogleg[1]) : 0
    const style = this.getMLeaderStyle()
    const gap = this.landingGap ?? style?.landingGap ?? 0
    const endAlong = unit.dot(end)

    let farAlong: number | undefined
    const bounds = this.getMTextBounds()
    if (bounds && this.getTextAttachmentSide() !== 0) {
      farAlong = Math.max(...bounds.map(corner => unit.dot(corner))) + gap
    } else {
      const anchor = this.getContentGripPoint()
      // Centered content: mirror the existing landing end about it.
      if (anchor) farAlong = 2 * unit.dot(anchor) - endAlong
    }
    if (farAlong == null) farAlong = endAlong

    const newEnd = end
      .clone()
      .add(unit.clone().multiplyScalar(farAlong - endAlong))
    const newConnection = newEnd
      .clone()
      .add(unit.clone().multiplyScalar(length))
    const directionType =
      reference.directionType === AcDbMLeaderDirectionType.Left
        ? AcDbMLeaderDirectionType.Right
        : reference.directionType === AcDbMLeaderDirectionType.Right
          ? AcDbMLeaderDirectionType.Left
          : reference.directionType
    const leaderIndex = this.addLeader({
      lastLeaderLinePoint: newConnection,
      lastLeaderLinePointSet: true,
      doglegVector: unit.clone().negate(),
      doglegVectorSet: true,
      doglegLength: length,
      directionType,
      leaderLines: [{ vertices: [tip] }]
    })
    return { leaderIndex, leaderLineIndex: 0 }
  }

  /**
   * Gets the axis-aligned extents computed from all geometry points.
   */

  get geometricExtents() {
    const points = this.collectGeometryPoints()
    return points.length > 0
      ? new AcGeBox3d().setFromPoints(points)
      : new AcGeBox3d()
  }

  /** @inheritdoc */
  override subGetIntersectCurves(): AcGeIntersectPrimitive[] {
    const primitives: AcGeIntersectPrimitive[] = []
    this._leaders.forEach(leader => {
      leader.leaderLines.forEach(line => {
        primitives.push(
          ...acdbIntersectPrimitivesFromPointPath(
            this.getLeaderLineDrawPoints(leader, line),
            false
          )
        )
      })
    })
    return primitives
  }

  /**
   * Gets grip points used for interactive editing.
   *
   * Mirrors AutoCAD's MLEADER grips: one grip per leader-line vertex
   * (arrowhead tip and intermediate vertices), one landing grip where the
   * leader lines meet the landing, one grip at the far end of the landing
   * (lengthen landing) and one content grip (text / block location).
   * Coincident internal points are never exposed as separate grips, so a
   * drag always edits the whole multileader consistently.
   *
   * @returns Grip points in the same order {@link subMoveGripPointsAt} uses.
   */
  subGetGripPoints() {
    return this.collectGrips().map(grip => grip.point)
  }

  /**
   * Moves grips returned by {@link subGetGripPoints}.
   *
   * - Vertex grips stretch that vertex only.
   * - The landing grip and the content grip move the content together with
   *   every landing (leader tips stay), flipping a landing to the other side
   *   of the content when the content crosses its leader (AutoCAD *Stretch*).
   * - The landing-end grip lengthens the landing along its direction and keeps
   *   the content attached (AutoCAD *Lengthen Landing*).
   *
   * @param indices Grip indices to move.
   * @param offset Displacement applied to the grips.
   * @returns The current entity instance for chaining.
   */
  subMoveGripPointsAt(indices: number[], offset: AcGeVector3dLike) {
    const grips = this.collectGrips()
    const selected: AcDbMLeaderGrip[] = []
    acdbForEachGripIndex(indices, index => {
      const grip = grips[index]
      if (grip) selected.push(grip)
    })
    // Landing and content grips both move the whole content; apply that once.
    let contentMoved = false
    for (const grip of selected) {
      if (grip.kind === 'vertex') {
        const line =
          this._leaders[grip.leaderIndex]?.leaderLines[grip.lineIndex]
        line?.vertices[grip.vertexIndex]?.add(offset)
      } else if (grip.kind === 'doglegEnd') {
        this.lengthenLanding(grip.leaderIndex, offset)
      } else if (!contentMoved) {
        contentMoved = true
        this.moveContentAndLandings(offset)
        this.reorientLandings()
      }
    }
    return this
  }
  /**
   * Local stretch: move selected stretch points via grip editing.
   */
  override subMoveStretchPointsAt(
    indices: number[],
    offset: AcGeVector3dLike
  ) {
    return acdbMoveStretchPointsViaGrips(this, indices, offset)
  }


  /**
   * Gets the object snap points for this multileader.
   */
  subGetOsnapPoints(
    osnapMode: AcDbOsnapMode,
    pickPoint: AcGePoint3dLike,
    _lastPoint: AcGePoint3dLike,
    snapPoints: AcGePoint3dLike[]
  ) {
    if (osnapMode === AcDbOsnapMode.Insertion) {
      if (this.contentBasePosition) {
        snapPoints.push(this.contentBasePosition)
      } else if (this._mtextContent) {
        snapPoints.push(this._mtextContent.anchorPoint)
      } else if (this._blockContent?.position) {
        snapPoints.push(this._blockContent.position)
      }
      return
    }

    this._leaders.forEach(leader => {
      leader.leaderLines.forEach(line => {
        const drawPoints = this.getLeaderLineDrawPoints(leader, line)
        if (drawPoints.length === 0) return

        switch (osnapMode) {
          case AcDbOsnapMode.EndPoint:
            snapPoints.push(...drawPoints)
            break
          case AcDbOsnapMode.MidPoint:
          case AcDbOsnapMode.Nearest:
          case AcDbOsnapMode.Perpendicular: {
            const candidates: AcGePoint3d[] = []
            for (let index = 0; index < drawPoints.length - 1; index++) {
              const segmentSnaps: AcGePoint3d[] = []
              acdbCollectLineSegmentOsnapPoints(
                drawPoints[index],
                drawPoints[index + 1],
                osnapMode,
                pickPoint,
                segmentSnaps
              )
              candidates.push(...segmentSnaps)
            }
            if (osnapMode === AcDbOsnapMode.MidPoint) {
              snapPoints.push(...candidates)
            } else {
              const nearest = acdbPickNearestOsnapPoint(pickPoint, candidates)
              if (nearest) snapPoints.push(nearest)
            }
            break
          }
          default:
            break
        }
      })
    })
  }

  /**
   * Applies a transformation matrix to this entity.
   *
   * Points are transformed and direction vectors stay unit vectors. Like
   * AutoCAD SCALE on a MULTILEADER, a scale also scales the whole annotation:
   * text height, arrowhead size, landing gap, dogleg length, text column
   * sizes and the block content scale are multiplied by the uniform scale
   * factor of the matrix.
   *
   * @param matrix Transformation matrix applied to all geometry and vectors.
   * @returns The current entity instance for chaining.
   */
  transformBy(matrix: AcGeMatrix3d) {
    const scale = acdbUniformScaleFactor(matrix)
    // Resolve style-driven sizes before any vector changes.
    if (Math.abs(scale - 1) > 1e-12) this.scaleSizes(scale)

    // Some points may be shared between fields; transform each object once.
    const transformed = new Set<AcGePoint3d>()
    const transformPoint = (point: AcGePoint3d | undefined) => {
      if (!point || transformed.has(point)) return
      point.applyMatrix4(matrix)
      transformed.add(point)
    }
    const transformDirection = (vector: AcGeVector3d | undefined) => {
      if (!vector) return
      vector.copy(acdbTransformVector(vector, matrix))
      if (vector.lengthSq() > 0) vector.normalize()
    }

    this._leaders.forEach(leader => {
      transformPoint(leader.lastLeaderLinePoint)
      transformPoint(leader.landingPoint)
      transformDirection(leader.doglegVector)
      leader.breaks.forEach(item => {
        transformPoint(item.start)
        transformPoint(item.end)
      })
      leader.leaderLines.forEach(line => {
        line.vertices.forEach(transformPoint)
        line.breaks.forEach(item => {
          transformPoint(item.start)
          transformPoint(item.end)
        })
      })
    })
    transformPoint(this._landingPoint)
    transformPoint(this.contentBasePosition)
    transformDirection(this._doglegVector)
    this._normal.copy(acdbTransformNormal(this._normal, matrix))
    transformPoint(this.textAnchor)
    transformPoint(this._mtextContent?.anchorPoint)
    transformDirection(this._textDirection)

    const xAxis = acdbTransformVector(AcGeVector3d.X_AXIS, matrix)
    const rotation = Math.atan2(xAxis.y, xAxis.x)
    this._textRotation += rotation
    const blockContent = this._blockContent
    if (blockContent) {
      transformPoint(blockContent.position)
      if (blockContent.normal) {
        blockContent.normal.copy(
          acdbTransformNormal(blockContent.normal, matrix)
        )
      }
      blockContent.rotation += rotation
      // DXF 47: the block content transform, premultiplied like the content.
      if (blockContent.transformationMatrix.length === 16) {
        blockContent.transformationMatrix = new AcGeMatrix3d()
          .fromArray(blockContent.transformationMatrix)
          .premultiply(matrix)
          .toArray()
      }
    }
    if (this._blockContentRotation != null) {
      this._blockContentRotation += rotation
    }
    transformPoint(this.planeOrigin)
    transformDirection(this.planeXAxisDirection)
    transformDirection(this.planeYAxisDirection)
    return this
  }

  /**
   * Multiplies every size of the annotation by `scale` (AutoCAD SCALE).
   *
   * Sizes that currently come from the multileader style are stored on the
   * entity (and the dogleg-length override flag is set) so the scaled value
   * is the one that is drawn.
   *
   * @param scale Uniform scale factor.
   */
  private scaleSizes(scale: number) {
    const style = this.getMLeaderStyle()
    this._textHeight = this.getBaseTextHeight() * scale
    this._arrowheadSize = this.getBaseArrowheadSize() * scale
    const landingGap = this._landingGap ?? style?.landingGap
    if (landingGap != null) this._landingGap = landingGap * scale
    const doglegLength = this.getResolvedDoglegLength()
    if (doglegLength != null) {
      this._doglegLength = doglegLength * scale
      this._propertyOverrideFlag =
        (this._propertyOverrideFlag ?? 0) | MLEADER_OVERRIDE_DOGLEG_LENGTH
    }
    this._leaders.forEach(leader => {
      if (leader.doglegLength != null) leader.doglegLength *= scale
    })
    if (this._contentScale != null) this._contentScale *= scale
    this._textWidth *= scale
    if (this._textColumnWidth != null) this._textColumnWidth *= scale
    if (this._textColumnGutterWidth != null) {
      this._textColumnGutterWidth *= scale
    }
    if (this._textColumnHeight != null) this._textColumnHeight *= scale
    this._blockContent?.scale.multiplyScalar(scale)
    this._blockContentScale?.multiplyScalar(scale)
  }

  get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [
        this.getGeneralProperties(),
        {
          groupName: 'leader',
          properties: [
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
              name: 'contentType',
              type: 'enum',
              editable: false,
              options: [
                {
                  label:
                    AcDbMLeaderContentType[AcDbMLeaderContentType.NoneContent],
                  value: AcDbMLeaderContentType.NoneContent
                },
                {
                  label:
                    AcDbMLeaderContentType[AcDbMLeaderContentType.BlockContent],
                  value: AcDbMLeaderContentType.BlockContent
                },
                {
                  label:
                    AcDbMLeaderContentType[AcDbMLeaderContentType.MTextContent],
                  value: AcDbMLeaderContentType.MTextContent
                },
                {
                  label:
                    AcDbMLeaderContentType[
                      AcDbMLeaderContentType.ToleranceContent
                    ],
                  value: AcDbMLeaderContentType.ToleranceContent
                }
              ],
              // Switching the content kind needs new content (MText, block,
              // tolerance) to be created, so it is shown read-only.
              accessor: {
                get: () => this.contentType
              }
            },
            {
              name: 'leaderLineType',
              type: 'enum',
              editable: true,
              options: [
                {
                  label:
                    AcDbMLeaderLineType[AcDbMLeaderLineType.InvisibleLeader],
                  value: AcDbMLeaderLineType.InvisibleLeader
                },
                {
                  label:
                    AcDbMLeaderLineType[AcDbMLeaderLineType.StraightLeader],
                  value: AcDbMLeaderLineType.StraightLeader
                },
                {
                  label: AcDbMLeaderLineType[AcDbMLeaderLineType.SplineLeader],
                  value: AcDbMLeaderLineType.SplineLeader
                }
              ],
              accessor: {
                get: () => this.leaderLineType,
                set: (value: AcDbMLeaderLineType) => {
                  this.leaderLineType = value
                }
              }
            },
            {
              name: 'doglegEnabled',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.doglegEnabled,
                set: (value: boolean) => {
                  this.doglegEnabled = value
                }
              }
            },
            {
              name: 'doglegLength',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.doglegLength,
                set: (value: number) => {
                  this.doglegLength = value
                }
              }
            },
            {
              name: 'leaderCount',
              type: 'int',
              editable: false,
              accessor: {
                get: () => this.numberOfLeaders
              }
            },
            {
              name: 'mleaderStyleId',
              type: 'string',
              editable: false,
              accessor: {
                get: () => this.mleaderStyleId
              }
            },
            {
              name: 'landingGap',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.landingGap ?? 0,
                set: (value: number) => {
                  this.landingGap = value
                }
              }
            },
            {
              name: 'blockContentId',
              type: 'string',
              editable: false,
              accessor: {
                get: () => this.blockContentId ?? ''
              }
            },
            {
              name: 'landingEnabled',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.landingEnabled ?? false,
                set: (value: boolean) => {
                  this.landingEnabled = value
                }
              }
            },
            {
              name: 'arrowheadSize',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.arrowheadSize ?? 0,
                set: (value: number) => {
                  this.arrowheadSize = value
                }
              }
            },
            acdbCreateProperty<AcCmColor | undefined>(
              'leaderLineColor',
              'color',
              () => this.getResolvedLeaderLineColor(),
              (value: AcCmColor | undefined) => {
                this.leaderLineColor = value
                this.setPropertyOverride(MLEADER_OVERRIDE_LEADER_LINE_COLOR)
              }
            )
          ]
        },
        {
          groupName: 'text',
          properties: [
            {
              name: 'contents',
              type: 'string',
              editable: true,
              accessor: {
                get: () => this.contents,
                set: (value: string) => {
                  this.contents = value
                }
              }
            },
            acdbCreateProperty<AcCmColor | undefined>(
              'textColor',
              'color',
              () => this.getResolvedTextColor(),
              (value: AcCmColor | undefined) => {
                this.textColor = value
                this.setPropertyOverride(MLEADER_OVERRIDE_TEXT_COLOR)
              }
            ),
            {
              name: 'textHeight',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.textHeight,
                set: (value: number) => {
                  this.textHeight = value
                }
              }
            },
            {
              name: 'textWidth',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.textWidth,
                set: (value: number) => {
                  this.textWidth = value
                }
              }
            },
            {
              name: 'textStyleName',
              type: 'string',
              editable: true,
              accessor: {
                get: () => this.textStyleName,
                set: (value: string) => {
                  this.textStyleName = value
                }
              }
            },
            {
              name: 'textRotation',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.textRotation,
                set: (value: number) => {
                  this.textRotation = value
                }
              }
            },
            {
              name: 'textAttachmentPoint',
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
                get: () => this.textAttachmentPoint,
                set: (value: AcGiMTextAttachmentPoint) => {
                  this.textAttachmentPoint = value
                }
              }
            },
            {
              name: 'textDrawingDirection',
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
                get: () => this.textDrawingDirection,
                set: (value: AcGiMTextFlowDirection) => {
                  this.textDrawingDirection = value
                }
              }
            },
            {
              name: 'textLineSpacingFactor',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.textLineSpacingFactor,
                set: (value: number) => {
                  this.textLineSpacingFactor = value
                }
              }
            }
          ]
        },
        {
          groupName: 'geometry',
          properties: [
            {
              name: 'landingPointX',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.landingPoint?.x ?? 0,
                set: (value: number) => {
                  const point = this.landingPoint
                  if (point) {
                    point.x = value
                    this.landingPoint = point
                  } else {
                    this.landingPoint = { x: value, y: 0, z: 0 }
                  }
                }
              }
            },
            {
              name: 'landingPointY',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.landingPoint?.y ?? 0,
                set: (value: number) => {
                  const point = this.landingPoint
                  if (point) {
                    point.y = value
                    this.landingPoint = point
                  } else {
                    this.landingPoint = { x: 0, y: value, z: 0 }
                  }
                }
              }
            },
            {
              name: 'landingPointZ',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.landingPoint?.z ?? 0,
                set: (value: number) => {
                  const point = this.landingPoint
                  if (point) {
                    point.z = value
                    this.landingPoint = point
                  } else {
                    this.landingPoint = { x: 0, y: 0, z: value }
                  }
                }
              }
            },
            {
              name: 'doglegVectorX',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.doglegVector.x,
                set: (value: number) => {
                  this.doglegVector = {
                    x: value,
                    y: this.doglegVector.y,
                    z: this.doglegVector.z
                  }
                }
              }
            },
            {
              name: 'doglegVectorY',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.doglegVector.y,
                set: (value: number) => {
                  this.doglegVector = {
                    x: this.doglegVector.x,
                    y: value,
                    z: this.doglegVector.z
                  }
                }
              }
            },
            {
              name: 'doglegVectorZ',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.doglegVector.z,
                set: (value: number) => {
                  this.doglegVector = {
                    x: this.doglegVector.x,
                    y: this.doglegVector.y,
                    z: value
                  }
                }
              }
            },
            ...acdbVector3dProperties('normal', () => this.normal),
            {
              name: 'textLocationX',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.textLocation?.x ?? 0,
                set: (value: number) => {
                  const point = this.textLocation
                  if (point) {
                    point.x = value
                    this.textLocation = point
                  } else {
                    this.textLocation = { x: value, y: 0, z: 0 }
                  }
                }
              }
            },
            {
              name: 'textLocationY',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.textLocation?.y ?? 0,
                set: (value: number) => {
                  const point = this.textLocation
                  if (point) {
                    point.y = value
                    this.textLocation = point
                  } else {
                    this.textLocation = { x: 0, y: value, z: 0 }
                  }
                }
              }
            },
            {
              name: 'textLocationZ',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.textLocation?.z ?? 0,
                set: (value: number) => {
                  const point = this.textLocation
                  if (point) {
                    point.z = value
                    this.textLocation = point
                  } else {
                    this.textLocation = { x: 0, y: 0, z: value }
                  }
                }
              }
            }
          ]
        }
      ]
    }
  }

  /**
   * @inheritdoc
   *
   * @returns The current entity instance with effective properties resolved.
   */
  override resolveEffectiveProperties() {
    super.resolveEffectiveProperties()
    if (this._mleaderStyleId) return

    const style = this.getDefaultMLeaderStyle()
    if (style) {
      this._mleaderStyleId = style.objectId
    }
  }
  /**
   * Builds renderable primitives for this multileader entity.
   *
   * @param renderer Graphics renderer used to create draw entities.
   * @returns A single entity, an entity group, or undefined when nothing is drawable.
   */
  /**
   * Resolves text/arrow sizes and metadata for the active CANNOSCALE when
   * this multileader is annotative.
   */
  resolveAnnotativePresentation(): {
    textHeight: number
    arrowheadSize: number
    textAnchor?: AcGePoint3d
    preferred?: AcDbAnnotationScaleContext
    annotationScale?: AcDbAnnotationScaleDrawInfo
  } {
    const baseTextHeight = this.getBaseTextHeight()
    const baseArrowSize = this.getBaseArrowheadSize()
    const contexts = acdbGetAnnotationScaleContexts(this)
    const isAnnotative =
      contexts.length > 0 ||
      this._annotativeScaleEnabled === true ||
      acdbIsAnnotativeObject(this)

    let textHeight = baseTextHeight
    let arrowheadSize = baseArrowSize
    let textAnchor: AcGePoint3d | undefined
    let preferred: AcDbAnnotationScaleContext | undefined
    let annotationScale: AcDbAnnotationScaleDrawInfo | undefined

    if (isAnnotative && contexts.length > 0) {
      preferred =
        acdbMatchAnnotationScaleContext(contexts, this.database?.cannoscale) ??
        contexts.find(c => c.isDefault) ??
        contexts[0]
      annotationScale = acdbBuildAnnotationScaleDrawInfo(contexts, preferred)
      const ctx = preferred.contextData
      if (ctx instanceof AcDbMLeaderObjectContextData) {
        if (ctx.textHeight > 0) textHeight = ctx.textHeight
        else {
          textHeight = acdbAnnotativeModelHeight(
            acdbAnnotativePaperHeight(baseTextHeight, contexts),
            preferred.scale.scaleFactor
          )
        }
        if (ctx.arrowheadSize > 0) arrowheadSize = ctx.arrowheadSize
        else {
          arrowheadSize = acdbAnnotativeModelHeight(
            acdbAnnotativePaperHeight(baseArrowSize, contexts),
            preferred.scale.scaleFactor
          )
        }
        if (ctx.hasTextAnchor) textAnchor = ctx.textAnchor.clone()
      } else {
        textHeight = acdbAnnotativeModelHeight(
          acdbAnnotativePaperHeight(baseTextHeight, contexts),
          preferred.scale.scaleFactor
        )
        arrowheadSize = acdbAnnotativeModelHeight(
          acdbAnnotativePaperHeight(baseArrowSize, contexts),
          preferred.scale.scaleFactor
        )
      }
    }

    return {
      textHeight,
      arrowheadSize,
      textAnchor,
      preferred,
      annotationScale
    }
  }

  /** @inheritdoc */
  override get hasInlineByBlockColor() {
    return acdbHasInlineByBlockColor(this.getRenderableMTextContent()?.text)
  }

  subWorldDraw(
    renderer: AcGiRenderer,
    delay?: boolean
  ): AcGiEntity | undefined {
    const presentation = this.resolveAnnotativePresentation()
    // Stash for arrow helpers called during this draw pass.
    this._drawPresentation = presentation

    const entities: AcGiEntity[] = []
    const traits = renderer.subEntityTraits
    const originalColor = traits.color
    const originalIsColorByLayer = traits.isColorByLayer
    const originalLineType = traits.lineType
    const originalLineWeight = traits.lineWeight
    const leaderLineColor = this.getResolvedLeaderLineColor()
    const leaderLineStyle = this.getResolvedLeaderLineStyle()
    const leaderLineWeight = this.getResolvedLeaderLineWeight()
    const textColor = this.getResolvedTextColor()

    if (
      this.getResolvedLeaderLineType() !== AcDbMLeaderLineType.InvisibleLeader
    ) {
      this.applyColorTraits(
        traits,
        leaderLineColor,
        originalColor,
        originalIsColorByLayer
      )
      this.applyLineTraits(traits, leaderLineStyle, leaderLineWeight)
      this._leaders.forEach(leader => {
        leader.leaderLines.forEach(line => {
          const points = this.getLeaderLineDrawPoints(leader, line)
          if (points.length > 0) {
            const leaderEntity = this.drawLeaderLine(renderer, points)
            if (leaderEntity) entities.push(leaderEntity)
          }
        })
        const doglegPoints = this.getDoglegPoints(leader)
        if (doglegPoints) {
          entities.push(renderer.lines(doglegPoints))
        }
      })
    }

    const mtextContent = this.getRenderableMTextContent()
    const shouldDrawMText =
      !!mtextContent &&
      (this.contentType === AcDbMLeaderContentType.MTextContent ||
        this.contentType === AcDbMLeaderContentType.NoneContent ||
        this.hasMText === true)
    if (shouldDrawMText && mtextContent) {
      this.applyColorTraits(
        traits,
        textColor,
        originalColor,
        originalIsColorByLayer
      )
      const textHeight = presentation.textHeight
      const mtextData: AcGiMTextData = {
        text: mtextContent.text,
        height: textHeight,
        width: this.getMTextRenderWidth(mtextContent.text, textHeight),
        position: presentation.textAnchor ?? mtextContent.anchorPoint,
        rotation: this.textRotation,
        directionVector: this.textDirection,
        attachmentPoint: this.textAttachmentPoint,
        drawingDirection: this.textDrawingDirection,
        lineSpaceFactor: this.textLineSpacingFactor,
        lineSpaceStyle: this.textLineSpacingStyle
      }
      // Nested MText must follow the same delay flag as top-level MTEXT so the
      // viewer can finish geometry asynchronously in worker render mode.
      entities.push(renderer.mtext(mtextData, this.getTextStyle(), delay))
    }

    // Block content (e.g. _TagCircle: CIRCLE + ATTDEF number) is stored on
    // the entity but was never drawn — only MText content went through this
    // path. Mirror INSERT: cache-draw the block and attach attribute graphics
    // for the overridden TAGNUMBER (and any other) values.
    const blockContentEntity = this.drawBlockContent(renderer, delay)
    if (blockContentEntity) {
      entities.push(blockContentEntity)
    }

    traits.color = originalColor
    traits.isColorByLayer = originalIsColorByLayer
    traits.lineType = originalLineType
    traits.lineWeight = originalLineWeight
    this._drawPresentation = undefined
    if (entities.length === 0) return undefined
    const drawable =
      entities.length === 1 ? entities[0] : renderer.group(entities)
    if (drawable && this.annotative) {
      let info: AcDbAnnotationScaleDrawInfo | undefined =
        presentation.annotationScale
      if (!info) {
        info = {
          drawnScaleFactor: 1,
          supportedScaleFactors: [1],
          supportedScaleNames: []
        }
      }
      const userData = (drawable.userData ??= {}) as {
        annotationScale?: AcDbAnnotationScaleDrawInfo
      }
      userData.annotationScale = info
    }
    return drawable
  }

  /**
   * Explodes this multileader like AutoCAD EXPLODE.
   *
   * The result mirrors what {@link subWorldDraw} shows: each leader line
   * becomes lines (a spline for spline leaders), each dogleg a line, each
   * arrowhead a block reference of the arrow block (or a solid for the
   * default closed filled arrow), the text content an {@link AcDbMText} and
   * block content a block reference. The parts take the multileader's
   * properties, with the leader-line / text colors, linetype and lineweight
   * resolved from the multileader style.
   */
  protected override subExplode(): AcDbEntity[] {
    const presentation = this.resolveAnnotativePresentation()
    this._drawPresentation = presentation
    try {
      return [
        ...this.explodeLeaderLines(),
        ...this.explodeContent(presentation)
      ]
    } finally {
      this._drawPresentation = undefined
    }
  }

  /**
   * Creates the leader lines, doglegs and arrowheads for {@link subExplode}.
   */
  private explodeLeaderLines(): AcDbEntity[] {
    const lineType = this.getResolvedLeaderLineType()
    if (lineType === AcDbMLeaderLineType.InvisibleLeader) return []

    const parts: AcDbEntity[] = []
    this._leaders.forEach(leader => {
      leader.leaderLines.forEach(line => {
        const points = this.getLeaderLineDrawPoints(leader, line)
        if (points.length === 0) return
        const linePoints = this.getLeaderLinePointsForDraw(points)
        if (
          linePoints.length >= 3 &&
          lineType === AcDbMLeaderLineType.SplineLeader
        ) {
          parts.push(
            new AcDbSpline(
              linePoints,
              'Uniform',
              Math.min(3, linePoints.length - 1)
            )
          )
        } else {
          parts.push(...acdbExplodePointPath(linePoints, false))
        }
        const arrow = this.createArrowheadEntity(points)
        if (arrow) parts.push(arrow)
      })
      const doglegPoints = this.getDoglegPoints(leader)
      if (doglegPoints) {
        parts.push(...acdbExplodePointPath(doglegPoints, false))
      }
    })

    const color = this.getResolvedLeaderLineColor()
    const lineTypeId = this.getResolvedLeaderLineTypeId()
    const lineTypeName = lineTypeId
      ? this.database.tables.linetypeTable.getIdAt(lineTypeId)?.name
      : undefined
    const lineWeight = this.getResolvedLeaderLineWeight()
    return parts.map(part => {
      part.setPropertiesFrom(this)
      if (color && !color.isByBlock) part.color = color
      // A ByBlock leader linetype follows the multileader itself, which
      // setPropertiesFrom has already copied.
      if (lineTypeName && lineTypeName.toUpperCase() !== 'BYBLOCK') {
        part.lineType = lineTypeName
      }
      if (lineWeight != null && lineWeight !== AcGiLineWeight.ByBlock) {
        part.lineWeight = lineWeight
      }
      return part
    })
  }

  /**
   * Creates the arrowhead entity of one leader line for {@link subExplode},
   * mirroring {@link drawArrowhead}.
   */
  private createArrowheadEntity(points: AcGePoint3d[]): AcDbEntity | undefined {
    if (!this.isArrowheadVisible()) return undefined
    const frame = this.getArrowheadFrame(points)
    if (!frame) return undefined

    const block = this.getResolvedArrowheadBlockTableRecord()
    if (block) {
      const size = this.getResolvedArrowheadSize()
      const insert = new AcDbBlockReference(block.name)
      insert.position = frame.tip
      insert.rotation = Math.atan2(frame.unit.y, frame.unit.x)
      insert.scaleFactors = { x: size, y: size, z: size }
      insert.normal = this.normal
      return insert
    }

    const arrowPoints = this.getArrowheadPoints(points)
    if (!arrowPoints) return undefined
    const solid = new AcDbSolid()
    solid.setPointAt(0, arrowPoints[0])
    solid.setPointAt(1, arrowPoints[1])
    solid.setPointAt(2, arrowPoints[2])
    solid.setPointAt(3, arrowPoints[2])
    return solid
  }

  /**
   * Creates the text and block content for {@link subExplode}.
   */
  private explodeContent(presentation: {
    textHeight: number
    textAnchor?: AcGePoint3d
  }): AcDbEntity[] {
    const parts: AcDbEntity[] = []
    const mtextContent = this.getRenderableMTextContent()
    const hasText =
      !!mtextContent &&
      (this.contentType === AcDbMLeaderContentType.MTextContent ||
        this.contentType === AcDbMLeaderContentType.NoneContent ||
        this.hasMText === true)
    if (hasText && mtextContent) {
      const mtext = new AcDbMText()
      mtext.setPropertiesFrom(this)
      mtext.contents = mtextContent.text
      mtext.height = presentation.textHeight
      mtext.width = this.getMTextRenderWidth(
        mtextContent.text,
        presentation.textHeight
      )
      mtext.location = presentation.textAnchor ?? mtextContent.anchorPoint
      mtext.rotation = this.textRotation
      mtext.direction = this.textDirection
      mtext.normal = this.normal
      mtext.attachmentPoint = this.textAttachmentPoint
      mtext.drawingDirection = this.textDrawingDirection
      mtext.lineSpacingFactor = this.textLineSpacingFactor
      if (this.textLineSpacingStyle != null) {
        mtext.lineSpacingStyle = this.textLineSpacingStyle
      }
      const styleName = this.getResolvedTextStyleName()
      if (styleName) mtext.styleName = styleName
      const textColor = this.getResolvedTextColor()
      if (textColor && !textColor.isByBlock) mtext.color = textColor
      parts.push(mtext)
    }

    const content = this._blockContent
    const blockPosition = this.getBlockContentPosition()
    if (
      content &&
      blockPosition &&
      (this.contentType === AcDbMLeaderContentType.BlockContent ||
        this.hasBlock === true)
    ) {
      const blockId = content.blockContentId ?? content.blockHandle
      const block = blockId
        ? this.database.tables.blockTable.getIdAt(blockId)
        : undefined
      if (block) {
        const insert = new AcDbBlockReference(block.name)
        insert.setPropertiesFrom(this)
        insert.database = this.database
        insert.position = blockPosition
        insert.rotation = content.rotation
        insert.scaleFactors = content.scale
        if (content.normal) insert.normal = content.normal
        if (content.color && !content.color.isByBlock) {
          insert.color = content.color
        }
        this.attachBlockContentAttributes(insert, block)
        parts.push(insert)
      }
    }
    return parts
  }

  /**
   * Adds the MLEADER style, linetype, arrow block, text style and block
   * content this entity references.
   *
   * @param deps - Dependency collector.
   */
  override collectCloneDependencies(deps: AcDbCloneDependencies): void {
    super.collectCloneDependencies(deps)
    deps.addId(this._mleaderStyleId)
    deps.addId(this._leaderStyleId)
    deps.addId(this._leaderLineTypeId)
    deps.addId(this._arrowheadId)
    deps.addId(this._textStyleId)
    deps.addId(this._blockContentId)
    deps.addId(this._blockContent?.blockContentId)
    deps.addId(this._blockContent?.blockHandle)
    this._arrowheadOverrides.forEach(override => deps.addId(override.handle))
    deps.addName('textStyle', this._textStyleName)
  }

  /**
   * Points a cloned MLEADER at the objects in the destination database.
   *
   * @param idMap - Id mapping of the current clone operation.
   */
  override translateClonedReferences(idMap: AcDbIdMapping): void {
    super.translateClonedReferences(idMap)
    const translate = (id: string | undefined) => idMap.translateReferenceId(id)
    this._mleaderStyleId = translate(this._mleaderStyleId) ?? ''
    this._leaderStyleId = translate(this._leaderStyleId)
    this._leaderLineTypeId = translate(this._leaderLineTypeId)
    this._arrowheadId = translate(this._arrowheadId)
    this._textStyleId = translate(this._textStyleId)
    this._blockContentId = translate(this._blockContentId)
    if (this._blockContent) {
      this._blockContent.blockContentId = translate(
        this._blockContent.blockContentId
      )
      this._blockContent.blockHandle = translate(this._blockContent.blockHandle)
    }
    this._arrowheadOverrides.forEach(override => {
      override.handle = translate(override.handle)
    })
    this._blockAttributes.forEach(attribute => {
      attribute.id = translate(attribute.id)
    })
    this._textStyleName = idMap.translateName('textStyle', this._textStyleName)
  }

  /**
   * Writes this multileader entity to DXF group codes.
   *
   * @param filer DXF filer that receives serialized values.
   * @returns The current entity instance for chaining.
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbMLeader')
    filer.writeInt16(170, this.leaderLineType)
    filer.writeBoolean(290, this.doglegEnabled)
    filer.writeDouble(41, this.doglegLength)
    filer.writeInt16(172, this.contentType)
    filer.writeVector3d(210, this.normal)
    filer.writeHandle(340, this.mleaderStyleId)
    if (this._landingPoint) filer.writePoint3d(10, this._landingPoint)
    filer.writeVector3d(11, this.doglegVector)

    if (this._mtextContent) {
      filer.writeString(1, this._mtextContent.text)
      filer.writePoint3d(12, this._mtextContent.anchorPoint)
      filer.writeDouble(40, this.textHeight)
      filer.writeDouble(42, this.textWidth)
      filer.writeAngle(50, this.textRotation)
      filer.writeString(7, this.textStyleName)
    }
    if (this._blockContent) {
      filer.writeHandle(341, this._blockContent.blockContentId ?? '')
      if (this._blockContent.position) {
        filer.writePoint3d(15, this._blockContent.position)
      }
      filer.writeVector3d(16, this._blockContent.scale)
      filer.writeAngle(52, this._blockContent.rotation)
    }

    this._leaders.forEach(leader => {
      if (leader.landingPoint) filer.writePoint3d(110, leader.landingPoint)
      if (leader.doglegVector) filer.writeVector3d(111, leader.doglegVector)
      filer.writeDouble(140, leader.doglegLength)
      filer.writeInt16(171, leader.leaderLines.length)
      leader.leaderLines.forEach(line => {
        filer.writeInt16(90, line.vertices.length)
        line.vertices.forEach(point => filer.writePoint3d(10, point))
      })
    })
    return this
  }

  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbMLeader')

    // Rebuild leaders from either native CONTEXT_DATA or legacy flat codes.
    this._leaders.length = 0

    let textContent = this._mtextContent?.text
    let textAnchor = this._mtextContent?.anchorPoint?.clone()
    let hasMTextContent = !!this._mtextContent
    let blockId = this._blockContent?.blockContentId
    let blockPos = this._blockContent?.position?.clone()
    let blockScale = this._blockContent?.scale?.clone()
    let blockRotation = this._blockContent?.rotation
    let blockNormal = this._blockContent?.normal?.clone()
    let blockColor = this._blockContent?.color?.clone()
    let blockMatrix = this._blockContent?.transformationMatrix
      ? [...this._blockContent.transformationMatrix]
      : ([] as number[])
    let hasBlockContent = !!this._blockContent
    let contentTypeSet = false
    // Native AutoCAD MULTILEADER uses CONTEXT_DATA / version (270). Older
    // dxfOutFields used a flat layout without those markers.
    let nativeFormat = false
    // CONTEXT_DATA group 140 is the scaled arrowhead size AutoCAD draws.
    // Entity-level group 42 is the unscaled override and must not overwrite it.
    let arrowheadSizeFromContext = false
    // CONTEXT_DATA group 171 is the side (1 left, 2 center, 3 right) the text
    // was placed with. Entity-level group 179 is the preset and can differ.
    let attachmentPointFromContext = false

    // Legacy flat-format accumulators (written by older dxfOutFields).
    let legacyLanding = this._landingPoint?.clone()
    let legacyDogleg = this._doglegVector.clone()
    let legacyLeader: AcDbMLeaderLeader | null = null
    let legacyLine: AcDbMLeaderLine | null = null
    let legacyInLeaders = false
    let legacyTextRotDeg: number | undefined

    const flushLegacyLine = () => {
      if (legacyLine && legacyLeader) {
        legacyLeader.leaderLines.push(legacyLine)
      }
      legacyLine = null
    }
    const flushLegacyLeader = () => {
      flushLegacyLine()
      if (legacyLeader) this.addLeader(legacyLeader)
      legacyLeader = null
    }

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)
      const s = String(item.value ?? '')

      switch (code) {
        case 100:
          filer.pushBackItem(item)
          flushLegacyLeader()
          this.finishMLeaderDxfIn(
            textContent,
            textAnchor,
            hasMTextContent,
            blockId,
            blockPos,
            blockScale,
            blockRotation,
            blockNormal,
            blockColor,
            blockMatrix,
            hasBlockContent,
            contentTypeSet,
            legacyLanding,
            legacyDogleg,
            legacyTextRotDeg
          )
          return this

        case 300:
          if (s === 'CONTEXT_DATA{') {
            nativeFormat = true
            const ctx = this.dxfInContextData(filer)
            if (ctx.hasArrowheadSize) arrowheadSizeFromContext = true
            if (ctx.hasTextAttachment) attachmentPointFromContext = true
            if (ctx.textContent != null) {
              textContent = ctx.textContent
              hasMTextContent = true
            }
            if (ctx.textAnchor) {
              textAnchor = ctx.textAnchor
              hasMTextContent = true
            }
            if (ctx.hasMText != null) this.hasMText = ctx.hasMText
            if (ctx.hasBlock != null) this.hasBlock = ctx.hasBlock
            if (ctx.blockContentId) {
              blockId = ctx.blockContentId
              hasBlockContent = this.isValidMLeaderHandle(ctx.blockContentId)
            }
            if (ctx.blockPosition) {
              blockPos = ctx.blockPosition
              hasBlockContent = true
            }
            if (ctx.blockScale) {
              blockScale = ctx.blockScale
              hasBlockContent = true
            }
            if (ctx.blockRotation != null) {
              blockRotation = ctx.blockRotation
              hasBlockContent = true
            }
            if (ctx.blockNormal) {
              blockNormal = ctx.blockNormal
              hasBlockContent = true
            }
            if (ctx.blockColor) {
              blockColor = ctx.blockColor
              hasBlockContent = true
            }
            if (ctx.blockMatrix.length > 0) {
              blockMatrix = ctx.blockMatrix
              hasBlockContent = true
            }
            if (hasMTextContent && !contentTypeSet) {
              this.contentType = AcDbMLeaderContentType.MTextContent
              contentTypeSet = true
            }
          }
          break

        case 270:
          nativeFormat = true
          this.version = n
          break
        case 340:
          this.leaderStyleId = s
          this.mleaderStyleId = s
          break
        case 90:
          if (!legacyInLeaders) this.propertyOverrideFlag = n
          else {
            flushLegacyLine()
            legacyLine = {
              vertices: [],
              breakPointIndexes: [],
              breaks: []
            }
          }
          break
        case 170:
          this.leaderLineType = n as AcDbMLeaderLineType
          break
        case 91:
          this.leaderLineColor = acdbDecodeMLeaderStyleRawColor(n)
          break
        case 341:
          if (nativeFormat) {
            this.leaderLineTypeId = s
          } else if (this.isValidMLeaderHandle(s)) {
            // Legacy dxfOutFields wrote block content id as group 341.
            blockId = s
            hasBlockContent = true
          } else {
            this.leaderLineTypeId = s
          }
          break
        case 171:
          if (!legacyInLeaders) this.leaderLineWeight = n
          break
        case 290:
          if (nativeFormat) this.landingEnabled = this.readDxfBoolean(item)
          else this.doglegEnabled = this.readDxfBoolean(item)
          break
        case 291:
          this.doglegEnabled = this.readDxfBoolean(item)
          break
        case 40:
          if (nativeFormat) this.doglegLength = n
          else this.textHeight = n
          break
        case 41:
          this.doglegLength = n
          break
        case 342:
          this.arrowheadId = s
          break
        case 42:
          if (nativeFormat) {
            // Prefer CONTEXT_DATA's scaled size (group 140). Entity-level
            // group 42 is unscaled and only applies when context omitted it;
            // multiply by overall content scale (CONTEXT_DATA group 40).
            if (!arrowheadSizeFromContext) {
              this.arrowheadSize = n * (this.contentScale ?? 1)
            }
          } else {
            this.textWidth = n
          }
          break
        case 172:
          this.contentType = n as AcDbMLeaderContentType
          contentTypeSet = true
          break
        case 343:
          this.textStyleId = s
          break
        case 173:
          this.textLeftAttachmentType = n
          break
        case 95:
          this.textRightAttachmentType = n
          break
        case 174:
          this.textAngleType = n
          break
        case 175:
          this.textAlignmentType = n
          break
        case 92:
          this.textColor = acdbDecodeMLeaderStyleRawColor(n)
          break
        case 292:
          this.textFrameEnabled = this.readDxfBoolean(item)
          break
        case 344:
          if (this.isValidMLeaderHandle(s)) {
            blockId = s
            this.blockContentId = s
            hasBlockContent = true
          }
          break
        case 93:
          this.blockContentColor = acdbDecodeMLeaderStyleRawColor(n)
          break
        case 10:
          if (legacyInLeaders) {
            filer.pushBackItem(item)
            const vertex = filer.readPoint3d(10)
            if (vertex && legacyLine) legacyLine.vertices.push(vertex)
          } else {
            filer.pushBackItem(item)
            const pt = filer.readPoint3d(10)
            if (!pt) break
            if (nativeFormat) {
              this.blockContentScale = new AcGeVector3d(pt)
              blockScale = new AcGeVector3d(pt)
              hasBlockContent = true
            } else {
              legacyLanding = pt
            }
          }
          break
        case 43:
          this.blockContentRotation = n
          blockRotation = n
          hasBlockContent = true
          break
        case 176:
          this.blockContentConnectionType = n
          break
        case 293:
          this.annotativeScaleEnabled = this.readDxfBoolean(item)
          break
        case 94: {
          this.arrowheadOverrides.push({ index: n })
          break
        }
        case 345: {
          const last =
            this.arrowheadOverrides[this.arrowheadOverrides.length - 1]
          if (last) last.handle = s
          else this.arrowheadOverrides.push({ index: 0, handle: s })
          break
        }
        case 330:
          this.blockAttributes.push({ id: s })
          break
        case 177: {
          const attr = this.blockAttributes[this.blockAttributes.length - 1]
          if (attr) attr.index = n
          break
        }
        case 44: {
          const attr = this.blockAttributes[this.blockAttributes.length - 1]
          if (attr) attr.width = n
          break
        }
        case 302: {
          const attr = this.blockAttributes[this.blockAttributes.length - 1]
          if (attr) attr.text = s
          break
        }
        case 294:
          this.textDirectionNegative = this.readDxfBoolean(item)
          break
        case 178:
          this.textAlignInIPE = n
          break
        case 179:
          // Preset side. CONTEXT_DATA group 171 is the side this text was
          // actually placed with, so it wins when both are present.
          if (n !== 0 && !attachmentPointFromContext) {
            this.textAttachmentPoint = n as AcGiMTextAttachmentPoint
          }
          break
        case 271:
          this.textAttachmentDirection = n as AcDbMLeaderTextAttachmentDirection
          break
        case 272:
          this.bottomTextAttachmentDirection = n
          break
        case 273:
          this.topTextAttachmentDirection = n
          break

        // ---- Legacy flat format (older dxfOutFields) ----
        case 210:
          filer.pushBackItem(item)
          {
            const normal = filer.readVector3d(210)
            if (normal) this.normal = normal
          }
          break
        case 110:
          flushLegacyLeader()
          legacyInLeaders = true
          filer.pushBackItem(item)
          {
            const landing = filer.readPoint3d(110)
            legacyLeader = {
              landingPoint: landing,
              doglegVector: new AcGeVector3d(1, 0, 0),
              doglegLength: 0,
              breaks: [],
              leaderLines: []
            }
          }
          break
        case 111:
          if (legacyLeader) {
            filer.pushBackItem(item)
            const dogleg = filer.readVector3d(111)
            if (dogleg) legacyLeader.doglegVector = dogleg
          }
          break
        case 140:
          if (legacyLeader) legacyLeader.doglegLength = n
          else this.arrowheadSize = n
          break
        case 1:
          textContent = s
          hasMTextContent = true
          break
        case 12:
          filer.pushBackItem(item)
          {
            const anchor = filer.readPoint3d(12)
            if (anchor) {
              textAnchor = anchor
              hasMTextContent = true
            }
          }
          break
        case 7:
          this.textStyleName = s
          break
        case 50:
          legacyTextRotDeg = n
          break
        case 15:
          filer.pushBackItem(item)
          {
            const pos = filer.readPoint3d(15)
            if (pos) {
              blockPos = pos
              hasBlockContent = true
            }
          }
          break
        case 16:
          filer.pushBackItem(item)
          {
            const scale = filer.readVector3d(16)
            if (scale) {
              blockScale = scale
              hasBlockContent = true
            }
          }
          break
        case 52:
          blockRotation = (n * Math.PI) / 180
          hasBlockContent = true
          break
        case 11:
          if (!legacyInLeaders && !nativeFormat) {
            filer.pushBackItem(item)
            const dogleg = filer.readVector3d(11)
            if (dogleg) legacyDogleg = dogleg
          }
          break
        default:
          break
      }
    }

    flushLegacyLeader()
    this.finishMLeaderDxfIn(
      textContent,
      textAnchor,
      hasMTextContent,
      blockId,
      blockPos,
      blockScale,
      blockRotation,
      blockNormal,
      blockColor,
      blockMatrix,
      hasBlockContent,
      contentTypeSet,
      legacyLanding,
      legacyDogleg,
      legacyTextRotDeg
    )
    return this
  }

  /**
   * Finalizes MLEADER fields after DXF group codes are consumed.
   */
  private finishMLeaderDxfIn(
    textContent: string | undefined,
    textAnchor: AcGePoint3d | undefined,
    hasMTextContent: boolean,
    blockId: string | undefined,
    blockPos: AcGePoint3d | undefined,
    blockScale: AcGeVector3d | undefined,
    blockRotation: number | undefined,
    blockNormal: AcGeVector3d | undefined,
    blockColor: AcCmColor | undefined,
    blockMatrix: number[],
    hasBlockContent: boolean,
    contentTypeSet: boolean,
    legacyLanding: AcGePoint3d | undefined,
    legacyDogleg: AcGeVector3d,
    legacyTextRotDeg: number | undefined
  ) {
    if (legacyLanding) this.landingPoint = legacyLanding
    this.doglegVector = legacyDogleg

    if (legacyTextRotDeg != null) {
      this.textRotation = (legacyTextRotDeg * Math.PI) / 180
    }

    // Resolve text style handle → name so font collection / renderer can find it.
    if (!this.textStyleName && this.textStyleId) {
      const record = this.database.tables.textStyleTable.getIdAt(
        this.textStyleId
      )
      if (record?.name) this.textStyleName = record.name
    }

    const anchor =
      textAnchor ?? this.textAnchor ?? this.contentBasePosition ?? legacyLanding
    if ((hasMTextContent || this.hasMText) && textContent != null && anchor) {
      this.mtextContent = {
        text: textContent,
        anchorPoint: anchor.clone()
      }
      if (!this.textAnchor) this.textAnchor = anchor.clone()
      if (!contentTypeSet) {
        this.contentType = AcDbMLeaderContentType.MTextContent
      }
    } else if (
      (hasMTextContent || this.hasMText) &&
      textContent != null &&
      !anchor
    ) {
      if (!contentTypeSet) {
        this.contentType = AcDbMLeaderContentType.MTextContent
      }
    }

    // Prefer MText when both content types appear (AutoCAD writes block-scale
    // fields even for MText leaders; blockContentId "0" must be ignored).
    if (
      hasBlockContent &&
      this.isValidMLeaderHandle(blockId) &&
      this.contentType !== AcDbMLeaderContentType.MTextContent &&
      !this.mtextContent
    ) {
      this.blockContent = {
        blockContentId: blockId,
        position: blockPos,
        scale: blockScale ?? new AcGeVector3d(1, 1, 1),
        rotation: blockRotation ?? 0,
        normal: blockNormal,
        color: blockColor,
        transformationMatrix: blockMatrix
      }
      if (
        !contentTypeSet &&
        this.contentType === AcDbMLeaderContentType.NoneContent
      ) {
        this.contentType = AcDbMLeaderContentType.BlockContent
      }
    }
  }

  /**
   * Parses the native AutoCAD `CONTEXT_DATA{ ... }` block (group 300/301).
   *
   * Mirrors dxf-json `parseContextData` so built-in DXF reading matches the
   * converter path used by `@mlightcad/dxf-json`.
   */
  private dxfInContextData(filer: AcDbDxfFiler): {
    textContent?: string
    textAnchor?: AcGePoint3d
    hasMText?: boolean
    hasBlock?: boolean
    hasArrowheadSize?: boolean
    hasTextAttachment?: boolean
    blockContentId?: string
    blockPosition?: AcGePoint3d
    blockScale?: AcGeVector3d
    blockRotation?: number
    blockNormal?: AcGeVector3d
    blockColor?: AcCmColor
    blockMatrix: number[]
  } {
    const result: {
      textContent?: string
      textAnchor?: AcGePoint3d
      hasMText?: boolean
      hasBlock?: boolean
      hasArrowheadSize?: boolean
      hasTextAttachment?: boolean
      blockContentId?: string
      blockPosition?: AcGePoint3d
      blockScale?: AcGeVector3d
      blockRotation?: number
      blockNormal?: AcGeVector3d
      blockColor?: AcCmColor
      blockMatrix: number[]
    } = { blockMatrix: [] }

    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)
      const s = String(item.value ?? '')

      if (code === 301) break
      if (code === 0) {
        filer.pushBackItem(item)
        break
      }

      switch (code) {
        case 10:
          filer.pushBackItem(item)
          this.contentBasePosition = filer.readPoint3d(10)
          break
        case 11:
          filer.pushBackItem(item)
          {
            const normal = filer.readVector3d(11)
            if (normal) this.normal = normal
          }
          break
        case 12:
          filer.pushBackItem(item)
          {
            const anchor = filer.readPoint3d(12)
            if (anchor) {
              result.textAnchor = anchor
              this.textAnchor = anchor.clone()
            }
          }
          break
        case 13:
          filer.pushBackItem(item)
          {
            const direction = filer.readVector3d(13)
            if (direction) this.textDirection = direction
          }
          break
        case 14:
          filer.pushBackItem(item)
          result.blockNormal = filer.readVector3d(14)
          break
        case 15:
          filer.pushBackItem(item)
          result.blockPosition = filer.readPoint3d(15)
          break
        case 16:
          filer.pushBackItem(item)
          result.blockScale = filer.readVector3d(16)
          break
        case 40:
          this.contentScale = n
          break
        case 41:
          // Character height. Code 44 is the height of the text box
          // (defined height), not of the letters, so it is not read here.
          if (n > 0) this.textHeight = n
          break
        case 42:
          // CONTEXT_DATA stores text rotation in radians.
          this.textRotation = n
          break
        case 43:
          // Width 0 means "auto" in AutoCAD — keep prior positive width.
          if (n > 0) this.textWidth = n
          break
        case 45:
          this.textLineSpacingFactor = n
          break
        case 46:
          result.blockRotation = n
          break
        case 47:
          result.blockMatrix.push(n)
          break
        case 90:
          this.textColor = acdbDecodeMLeaderStyleRawColor(n)
          break
        case 91:
          this.textBackgroundColor = acdbDecodeMLeaderStyleRawColor(n)
          break
        case 92:
          this.textBackgroundTransparency = n
          break
        case 93:
          result.blockColor = acdbDecodeMLeaderStyleRawColor(n)
          break
        case 110:
          filer.pushBackItem(item)
          this.planeOrigin = filer.readPoint3d(110)
          break
        case 111:
          filer.pushBackItem(item)
          this.planeXAxisDirection = filer.readVector3d(111)
          break
        case 112:
          filer.pushBackItem(item)
          this.planeYAxisDirection = filer.readVector3d(112)
          break
        case 140:
          // Scaled arrowhead size (what AutoCAD draws).
          this.arrowheadSize = n
          result.hasArrowheadSize = true
          break
        case 141:
          this.textBackgroundScaleFactor = n
          break
        case 142:
          this.textColumnWidth = n
          break
        case 143:
          this.textColumnGutterWidth = n
          break
        case 144:
          this.textColumnHeight = n
          break
        case 145:
          this.landingGap = n
          break
        case 170:
          this.textLineSpacingStyle = n
          break
        case 171:
          this.textAttachment = n
          if (n >= 1 && n <= 3) {
            this.textAttachmentPoint = n as AcGiMTextAttachmentPoint
            result.hasTextAttachment = true
          }
          break
        case 172:
          this.textFlowDirection = n
          break
        case 173:
          this.textColumnType = n
          break
        case 290:
          result.hasMText = this.readDxfBoolean(item)
          this.hasMText = result.hasMText
          break
        case 291:
          this.textBackgroundColorOn = this.readDxfBoolean(item)
          break
        case 292:
          this.textFillOn = this.readDxfBoolean(item)
          break
        case 293:
          this.textUseAutoHeight = this.readDxfBoolean(item)
          break
        case 294:
          this.textColumnFlowReversed = this.readDxfBoolean(item)
          break
        case 295:
          this.textUseWordBreak = this.readDxfBoolean(item)
          break
        case 296:
          result.hasBlock = this.readDxfBoolean(item)
          this.hasBlock = result.hasBlock
          break
        case 297:
          this.planeNormalReversed = this.readDxfBoolean(item)
          break
        case 302:
          if (s === 'LEADER{') {
            const leader = this.dxfInLeaderSection(filer)
            this.addLeader(leader)
          }
          break
        case 304:
          if (s !== 'LEADER_LINE{') {
            result.textContent = s
            this.hasMText = true
          }
          break
        case 340:
          this.textStyleId = s
          break
        case 341:
          result.blockContentId = s
          if (this.isValidMLeaderHandle(s)) this.blockContentId = s
          break
        default:
          break
      }
    }

    return result
  }

  /**
   * Parses one `LEADER{ ... }` section (group 302/303) inside CONTEXT_DATA.
   */
  private dxfInLeaderSection(filer: AcDbDxfFiler): AcDbMLeaderLeader {
    const leader: AcDbMLeaderLeader = {
      breaks: [],
      leaderLines: []
    }
    let currentBreak: AcDbMLeaderBreak | undefined

    const pushBreak = () => {
      if (!currentBreak) return
      leader.breaks.push(currentBreak)
      currentBreak = undefined
    }

    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)
      const s = String(item.value ?? '')

      if (code === 303) {
        pushBreak()
        break
      }
      if (code === 0 || code === 301) {
        filer.pushBackItem(item)
        pushBreak()
        break
      }

      switch (code) {
        case 290:
          leader.lastLeaderLinePointSet = this.readDxfBoolean(item)
          break
        case 291:
          leader.doglegVectorSet = this.readDxfBoolean(item)
          break
        case 10:
          filer.pushBackItem(item)
          leader.lastLeaderLinePoint = filer.readPoint3d(10)
          break
        case 11:
          filer.pushBackItem(item)
          leader.doglegVector = filer.readVector3d(11)
          break
        case 12:
          filer.pushBackItem(item)
          {
            const start = filer.readPoint3d(12)
            if (start) currentBreak = { start, end: start.clone() }
          }
          break
        case 13:
          filer.pushBackItem(item)
          {
            const end = filer.readPoint3d(13)
            if (currentBreak && end) {
              currentBreak.end = end
              pushBreak()
            }
          }
          break
        case 90:
          leader.leaderBranchIndex = n
          break
        case 40:
          leader.doglegLength = n
          break
        case 304:
          if (s === 'LEADER_LINE{') {
            leader.leaderLines.push(this.dxfInLeaderLine(filer))
          }
          break
        default:
          break
      }
    }

    return leader
  }

  /**
   * Parses one `LEADER_LINE{ ... }` block (group 304/305) inside a LEADER section.
   */
  private dxfInLeaderLine(filer: AcDbDxfFiler): AcDbMLeaderLine {
    const line: AcDbMLeaderLine = {
      vertices: [],
      breakPointIndexes: [],
      breaks: []
    }
    let currentBreak: AcDbMLeaderBreak | undefined

    const pushBreak = () => {
      if (!currentBreak) return
      line.breaks.push(currentBreak)
      currentBreak = undefined
    }

    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)

      if (code === 305) {
        pushBreak()
        break
      }
      if (code === 0 || code === 303 || code === 301) {
        filer.pushBackItem(item)
        pushBreak()
        break
      }

      switch (code) {
        case 10:
          filer.pushBackItem(item)
          {
            const vertex = filer.readPoint3d(10)
            if (vertex) line.vertices.push(vertex)
          }
          break
        case 11:
          filer.pushBackItem(item)
          {
            const start = filer.readPoint3d(11)
            if (start) {
              currentBreak = {
                index: currentBreak?.index,
                start,
                end: start.clone()
              }
            }
          }
          break
        case 12:
          filer.pushBackItem(item)
          {
            const end = filer.readPoint3d(12)
            if (currentBreak && end) {
              currentBreak.end = end
              pushBreak()
            }
          }
          break
        case 90:
          line.breakPointIndexes.push(n)
          currentBreak = {
            index: n,
            start: currentBreak?.start ?? new AcGePoint3d(),
            end: currentBreak?.end ?? new AcGePoint3d()
          }
          break
        case 91:
          line.leaderLineIndex = n
          break
        default:
          break
      }
    }

    return line
  }

  private readDxfBoolean(item: AcDbTypedValue): boolean {
    if (typeof item.value === 'boolean') return item.value
    const n = Number(item.value)
    if (Number.isFinite(n)) return n !== 0
    const s = String(item.value ?? '')
    return s !== '' && s !== '0'
  }

  private isValidMLeaderHandle(id: string | undefined): id is string {
    return id != null && id !== '' && id !== '0'
  }

  /**
   * Creates a concrete point from point-like input.
   *
   * @param point Source point-like value.
   * @returns A newly created point instance.
   */
  private createPoint(point: AcGePoint3dLike) {
    return new AcGePoint3d().copy(point)
  }

  /**
   * Normalizes one leader-line payload into internal storage format.
   *
   * @param line Source leader-line payload.
   * @returns A normalized leader line.
   */
  private createLeaderLine(line: AcDbMLeaderLineLike): AcDbMLeaderLine {
    return {
      vertices: line.vertices?.map(point => this.createPoint(point)) ?? [],
      breakPointIndexes: line.breakPointIndexes
        ? [...line.breakPointIndexes]
        : [],
      leaderLineIndex: line.leaderLineIndex,
      breaks:
        line.breaks?.map(item => ({
          index: item.index,
          start: this.createPoint(item.start),
          end: this.createPoint(item.end)
        })) ?? []
    }
  }

  /**
   * Creates a deep clone of a leader branch.
   *
   * @param leader Leader branch to clone.
   * @returns A deep-cloned leader branch.
   */
  private cloneLeader(leader: AcDbMLeaderLeader): AcDbMLeaderLeader {
    return {
      lastLeaderLinePoint: leader.lastLeaderLinePoint?.clone(),
      lastLeaderLinePointSet: leader.lastLeaderLinePointSet,
      landingPoint: leader.landingPoint?.clone(),
      doglegVector: leader.doglegVector?.clone(),
      doglegVectorSet: leader.doglegVectorSet,
      doglegLength: leader.doglegLength,
      breaks: leader.breaks.map(item => ({
        index: item.index,
        start: item.start.clone(),
        end: item.end.clone()
      })),
      leaderBranchIndex: leader.leaderBranchIndex,
      directionType: leader.directionType,
      leaderLines: leader.leaderLines.map(line => ({
        vertices: line.vertices.map(point => point.clone()),
        breakPointIndexes: [...line.breakPointIndexes],
        leaderLineIndex: line.leaderLineIndex,
        breaks: line.breaks.map(item => ({
          index: item.index,
          start: item.start.clone(),
          end: item.end.clone()
        }))
      }))
    }
  }

  /**
   * Validates that a leader index is in range.
   *
   * @param leaderIndex Leader branch index to validate.
   * @throws {Error} Thrown when `leaderIndex` is outside valid range.
   * @returns `void`.
   */
  private checkLeaderIndex(leaderIndex: number) {
    if (leaderIndex < 0 || leaderIndex >= this._leaders.length) {
      throw new Error('The leader index is out of range!')
    }
  }

  /**
   * Gets a mutable leader line by branch and line index.
   *
   * @param leaderIndex Leader branch index.
   * @param leaderLineIndex Leader-line index in the branch.
   * @returns The mutable leader line reference.
   */
  private getMutableLeaderLine(
    leaderIndex: number,
    leaderLineIndex: number
  ): AcDbMLeaderLine {
    this.checkLeaderIndex(leaderIndex)
    const line = this._leaders[leaderIndex].leaderLines[leaderLineIndex]
    if (!line) {
      throw new Error('The leader line index is out of range!')
    }
    return line
  }

  /**
   * Collects all geometry points contributing to draw/extents calculations.
   *
   * @returns Geometry point collection.
   */
  private collectGeometryPoints() {
    const points: AcGePoint3d[] = []
    this._leaders.forEach(leader => {
      if (leader.lastLeaderLinePoint) points.push(leader.lastLeaderLinePoint)
      if (leader.landingPoint) points.push(leader.landingPoint)
      leader.breaks.forEach(item => points.push(item.start, item.end))
      leader.leaderLines.forEach(line => {
        points.push(...line.vertices)
        line.breaks.forEach(item => points.push(item.start, item.end))
      })
      const doglegPoints = this.getDoglegPoints(leader)
      if (doglegPoints) points.push(...doglegPoints)
      leader.leaderLines.forEach(line => {
        const arrowPoints = this.getArrowheadPoints(
          this.getLeaderLineDrawPoints(leader, line)
        )
        if (arrowPoints) points.push(...arrowPoints)
      })
    })
    if (this._landingPoint) points.push(this._landingPoint)
    if (this.contentBasePosition) points.push(this.contentBasePosition)
    if (this.textAnchor) points.push(this.textAnchor)
    if (this._mtextContent) points.push(this._mtextContent.anchorPoint)
    if (this._blockContent?.position) points.push(this._blockContent.position)
    if (this.planeOrigin) points.push(this.planeOrigin)
    return points
  }

  /**
   * Estimated world corners of the MText content, or `undefined` when the
   * multileader has no MText content.
   */
  private getMTextBounds() {
    if (
      !this._mtextContent ||
      this._contentType === AcDbMLeaderContentType.BlockContent
    ) {
      return undefined
    }
    const layout = acdbResolveMTextLayoutMetrics({
      contents: this._mtextContent.text,
      height: this.getBaseTextHeight(),
      width: this._textWidth,
      extentsWidth: 0,
      lineSpacingFactor: this.textLineSpacingFactor,
      lineSpacingStyle: this.textLineSpacingStyle,
      attachmentPoint: this.textAttachmentPoint,
      rotation: this.textRotation,
      direction: new AcGeVector3d(this.textDirection),
      location: this._mtextContent.anchorPoint
    })
    return acdbCollectMTextOrientedCorners(layout)
  }

  /**
   * Center of the content used to decide which side a new leader joins.
   */
  private getContentCenter() {
    const bounds = this.getMTextBounds()
    if (bounds && bounds.length > 0) {
      return new AcGeBox3d().setFromPoints(bounds).getCenter(new AcGePoint3d())
    }
    return this.getContentGripPoint()?.clone()
  }

  /**
   * Builds the AutoCAD-style grip list shared by {@link subGetGripPoints} and
   * {@link subMoveGripPointsAt}.
   */
  private collectGrips(): AcDbMLeaderGrip[] {
    const grips: AcDbMLeaderGrip[] = []
    const hasGrip = (kind: AcDbMLeaderGripKind, point: AcGePoint3d) =>
      grips.some(grip => grip.kind === kind && grip.point.equals(point))

    this._leaders.forEach((leader, leaderIndex) => {
      const connection = this.getLeaderConnectionPoint(leader)
      leader.leaderLines.forEach((line, lineIndex) => {
        line.vertices.forEach((vertex, vertexIndex) => {
          // Lines written by older code store the landing point as their last
          // vertex; the landing grip already represents it.
          if (connection && vertex.equals(connection)) return
          grips.push({
            kind: 'vertex',
            point: vertex.clone(),
            leaderIndex,
            lineIndex,
            vertexIndex
          })
        })
      })
      if (connection && !hasGrip('landing', connection)) {
        grips.push({
          kind: 'landing',
          point: connection.clone(),
          leaderIndex,
          lineIndex: -1,
          vertexIndex: -1
        })
      }
      const dogleg = this.getDoglegPoints(leader)
      if (
        dogleg &&
        !dogleg[1].equals(dogleg[0]) &&
        !hasGrip('doglegEnd', dogleg[1])
      ) {
        grips.push({
          kind: 'doglegEnd',
          point: dogleg[1].clone(),
          leaderIndex,
          lineIndex: -1,
          vertexIndex: -1
        })
      }
    })

    // Added last so its handle sits on top when it coincides with a landing.
    const content = this.getContentGripPoint()
    if (content) {
      grips.push({
        kind: 'content',
        point: content.clone(),
        leaderIndex: -1,
        lineIndex: -1,
        vertexIndex: -1
      })
    }
    return grips
  }

  /**
   * Point where the leader lines of one branch meet its landing.
   */
  private getLeaderConnectionPoint(leader: AcDbMLeaderLeader) {
    return (
      leader.lastLeaderLinePoint ?? leader.landingPoint ?? this._landingPoint
    )
  }

  /**
   * Location of the content grip: MText location or block position.
   */
  private getContentGripPoint() {
    if (this._contentType === AcDbMLeaderContentType.BlockContent) {
      return this._blockContent?.position ?? this.contentBasePosition
    }
    return this._mtextContent?.anchorPoint
  }

  /**
   * Unit landing direction of one branch (from the leader towards content).
   */
  private getLandingDirection(leader: AcDbMLeaderLeader) {
    const vector = (leader.doglegVector ?? this._doglegVector).clone()
    if (vector.lengthSq() === 0) return undefined
    return vector.normalize()
  }

  /**
   * Translates the content (text / block and their stored anchors).
   */
  private translateContent(offset: AcGeVector3dLike, moved: Set<AcGePoint3d>) {
    const move = (point: AcGePoint3d | undefined) => {
      if (!point || moved.has(point)) return
      point.add(offset)
      moved.add(point)
    }
    move(this.contentBasePosition)
    move(this.textAnchor)
    move(this._mtextContent?.anchorPoint)
    if (this._blockContent) {
      move(this._blockContent.position)
      const matrix = this._blockContent.transformationMatrix
      if (matrix.length === 16) {
        matrix[12] += offset.x
        matrix[13] += offset.y
        matrix[14] += offset.z ?? 0
      }
    }
  }

  /**
   * Moves one branch's landing (connection point) and any leader-line
   * vertex stored on top of it.
   */
  private translateLanding(
    leader: AcDbMLeaderLeader,
    offset: AcGeVector3dLike,
    moved: Set<AcGePoint3d>
  ) {
    const old = this.getLeaderConnectionPoint(leader)?.clone()
    const move = (point: AcGePoint3d | undefined) => {
      if (!point || moved.has(point)) return
      point.add(offset)
      moved.add(point)
    }
    move(leader.lastLeaderLinePoint)
    move(leader.landingPoint)
    if (!leader.lastLeaderLinePoint && !leader.landingPoint) {
      move(this._landingPoint)
    }
    if (!old) return
    leader.leaderLines.forEach(line => {
      const last = line.vertices[line.vertices.length - 1]
      if (line.vertices.length > 1 && last.equals(old)) move(last)
    })
  }

  /**
   * Rigidly moves the content and every landing; leader vertices stay.
   */
  private moveContentAndLandings(offset: AcGeVector3dLike) {
    const moved = new Set<AcGePoint3d>()
    this._leaders.forEach(leader =>
      this.translateLanding(leader, offset, moved)
    )
    this.translateContent(offset, moved)
  }

  /**
   * Lengthens (or shortens) the landing of one branch and keeps the content
   * and the other landings attached to it.
   */
  private lengthenLanding(leaderIndex: number, offset: AcGeVector3dLike) {
    const leader = this._leaders[leaderIndex]
    if (!leader) return
    const dogleg = this.getDoglegPoints(leader)
    const unit = this.getLandingDirection(leader)
    if (!dogleg || !unit) return

    const length = dogleg[0].distanceTo(dogleg[1])
    const delta = unit.dot(new AcGeVector3d(offset))
    const newLength = Math.max(0, length + delta)
    const shift = unit.clone().multiplyScalar(newLength - length)
    const connection = dogleg[0].clone()

    const moved = new Set<AcGePoint3d>()
    this._leaders.forEach(other => {
      const otherConnection = this.getLeaderConnectionPoint(other)
      const otherUnit = this.getLandingDirection(other)
      const sharesLanding =
        other === leader ||
        (!!otherConnection &&
          otherConnection.equals(connection) &&
          !!otherUnit &&
          otherUnit.dot(unit) > 0)
      if (sharesLanding) {
        other.doglegLength = newLength
      } else {
        this.translateLanding(other, shift, moved)
      }
    })
    this.translateContent(shift, moved)
  }

  /**
   * Flips landings whose leader now arrives from the content side, so the
   * landing always points from the leader towards the content (AutoCAD
   * switches the landing to the other side of the text in that case).
   */
  private reorientLandings() {
    const directions = new Set<string>()
    this._leaders.forEach(leader => {
      const unit = this.getLandingDirection(leader)
      if (unit) directions.add(`${Math.round(unit.x)},${Math.round(unit.y)}`)
    })
    // Leaders on both sides of the content: the content cannot cross one
    // side without crossing the other, so keep the current layout.
    if (directions.size > 1) return

    this._leaders.forEach(leader => {
      const connection = this.getLeaderConnectionPoint(leader)
      const unit = this.getLandingDirection(leader)
      if (!connection || !unit) return
      if (!this.isLandingApproachedFromBehind(leader, connection, unit)) {
        return
      }

      const dogleg = this.getDoglegPoints(leader)
      const end = dogleg ? dogleg[1].clone() : connection.clone()
      const length = dogleg ? dogleg[0].distanceTo(dogleg[1]) : 0
      const style = this.getMLeaderStyle()
      const gap = this.landingGap ?? style?.landingGap ?? 0
      const side = this.getTextAttachmentSide()
      const horizontal = Math.abs(unit.x) >= Math.abs(unit.y)
      let newEnd: AcGePoint3d

      if (side !== 0 && horizontal && this._mtextContent) {
        // Move the attachment to the opposite glyph edge so the text stays
        // put, then place the landing one gap past that edge. Only flipping
        // textAttachmentPoint in place would reinterpret the same world
        // point as the other edge and jump the glyphs by the text width.
        const bounds = this.getMTextBounds()
        const newSide = -side
        const type =
          newSide > 0
            ? (this.textLeftAttachmentType ?? style?.textLeftAttachmentType)
            : (this.textRightAttachmentType ?? style?.textRightAttachmentType)
        const height = this.getBaseTextHeight()
        const { row, offsetY } = acdbMLeaderTextVerticalPlacement(
          type ?? 1,
          height,
          gap
        )
        if (bounds && bounds.length > 0) {
          const minX = Math.min(...bounds.map(corner => corner.x))
          const maxX = Math.max(...bounds.map(corner => corner.x))
          this._mtextContent.anchorPoint.x = newSide > 0 ? minX : maxX
        }
        this._mtextContent.anchorPoint.y = end.y + offsetY
        if (this.textAnchor) {
          this.textAnchor.copy(this._mtextContent.anchorPoint)
        }
        this.textAttachmentPoint = (row +
          (newSide > 0 ? 0 : 2)) as AcGiMTextAttachmentPoint
        // Landing end sits one gap past the new attachment, outward along
        // the old unit (the approach side after the dogleg is negated).
        newEnd = this._mtextContent.anchorPoint
          .clone()
          .add(unit.clone().multiplyScalar(gap))
        newEnd.y = end.y
        newEnd.z = end.z
      } else {
        const anchor = this.getContentGripPoint()
        if (!anchor) return
        const toAnchor = unit.dot(new AcGeVector3d().subVectors(anchor, end))
        // Mirror the landing end about the content location along the landing.
        newEnd = end.clone().add(unit.clone().multiplyScalar(2 * toAnchor))
      }

      const newConnection = newEnd
        .clone()
        .add(unit.clone().multiplyScalar(length))
      const delta = new AcGeVector3d().subVectors(newConnection, connection)
      this.translateLanding(leader, delta, new Set())
      leader.doglegVector = unit.clone().negate()
      if (leader.directionType === AcDbMLeaderDirectionType.Left) {
        leader.directionType = AcDbMLeaderDirectionType.Right
      } else if (leader.directionType === AcDbMLeaderDirectionType.Right) {
        leader.directionType = AcDbMLeaderDirectionType.Left
      }
      if (this.contentBasePosition) this.contentBasePosition.copy(newEnd)
    })
  }

  /**
   * True when at least one leader line of the branch approaches the landing
   * from the content side (content has crossed that tip).
   */
  private isLandingApproachedFromBehind(
    leader: AcDbMLeaderLeader,
    connection: AcGePoint3d,
    unit: AcGeVector3d
  ) {
    for (const line of leader.leaderLines) {
      for (let i = line.vertices.length - 1; i >= 0; i--) {
        if (line.vertices[i].equals(connection)) continue
        const along = unit.dot(
          new AcGeVector3d().subVectors(connection, line.vertices[i])
        )
        if (along < 0) return true
        break
      }
    }
    return false
  }

  /**
   * Horizontal side the MText is attached by: `1` left, `-1` right, `0`
   * centered or not MText.
   */
  private getTextAttachmentSide() {
    if (
      !this._mtextContent ||
      this._contentType === AcDbMLeaderContentType.BlockContent
    ) {
      return 0
    }
    switch (this.textAttachmentPoint) {
      case AcGiMTextAttachmentPoint.TopLeft:
      case AcGiMTextAttachmentPoint.MiddleLeft:
      case AcGiMTextAttachmentPoint.BottomLeft:
        return 1
      case AcGiMTextAttachmentPoint.TopRight:
      case AcGiMTextAttachmentPoint.MiddleRight:
      case AcGiMTextAttachmentPoint.BottomRight:
        return -1
      default:
        return 0
    }
  }

  /**
   * Resolves the final draw points for a leader line.
   *
   * @param leader Owning leader branch.
   * @param line Leader line to resolve.
   * @returns The resolved draw-point sequence.
   */
  private getLeaderLineDrawPoints(
    leader: AcDbMLeaderLeader,
    line: AcDbMLeaderLine
  ) {
    if (line.vertices.length === 0) return []

    // AutoCAD stores only the arrowhead and intermediate vertices; the line
    // always ends where the branch meets its landing.
    let end =
      leader.lastLeaderLinePoint ??
      leader.landingPoint ??
      this._landingPoint ??
      this.contentBasePosition
    const last = line.vertices[line.vertices.length - 1]
    if (!end) return line.vertices

    // Block content (e.g. _TagCircle balloons): CONTEXT_DATA keeps the
    // connection at the block insertion / center, but AutoCAD draws the
    // stroke only to the content outline. Pull the end back to that edge.
    const anchor = last.equals(end)
      ? line.vertices.length >= 2
        ? line.vertices[line.vertices.length - 2]
        : last
      : last
    const clipped = this.clipLeaderEndToBlockContent(anchor, end)
    if (clipped) end = clipped

    if (last.equals(end)) return line.vertices
    return [...line.vertices, end]
  }

  /**
   * Clips a leader end point to the block-content outline along the segment
   * from `from` (arrow / previous vertex) toward `to` (stored connection).
   *
   * Prefers a CIRCLE in the content block (balloon radius × scale). Falls
   * back to the block's axis-aligned extents. Returns `undefined` when there
   * is no block content or the segment does not reach the outline.
   */
  private clipLeaderEndToBlockContent(
    from: AcGePoint3d,
    to: AcGePoint3d
  ): AcGePoint3d | undefined {
    if (!this.shouldDrawBlockContent()) return undefined
    const content = this._blockContent
    const center = this.getBlockContentPosition()
    if (!content || !center) return undefined

    const scaleX = Math.abs(content.scale?.x ?? 1) || 1
    const block = this.getBlockContentTableRecord()
    if (!block) return undefined

    let radius = 0
    let maxAbsX = 0
    let maxAbsY = 0
    acdbVisitBlock(acdbMeasuredBlocks, block, entity => {
      if (entity instanceof AcDbCircle) {
        const r = entity.radius * scaleX
        if (r > radius) radius = r
      }
      const extents = entity.geometricExtents
      if (extents.isEmpty()) return
      const hx =
        Math.max(Math.abs(extents.min.x), Math.abs(extents.max.x)) * scaleX
      const hy =
        Math.max(Math.abs(extents.min.y), Math.abs(extents.max.y)) * scaleX
      if (hx > maxAbsX) maxAbsX = hx
      if (hy > maxAbsY) maxAbsY = hy
    })

    const dir = new AcGeVector3d().subVectors(to, from)
    const len = dir.length()
    if (len <= 1e-12) return undefined
    const unit = dir.multiplyScalar(1 / len)

    // Ray from `from` toward `to`: P(t) = from + t * unit, t in [0, len].
    // Prefer the circle outline when present (balloon tags).
    if (radius > 0) {
      const f = new AcGeVector3d().subVectors(from, center)
      const b = 2 * f.dot(unit)
      const c = f.lengthSq() - radius * radius
      const disc = b * b - 4 * c
      if (disc >= 0) {
        const sqrt = Math.sqrt(disc)
        const t0 = (-b - sqrt) / 2
        const t1 = (-b + sqrt) / 2
        // Entering the circle from outside: the smaller positive root.
        const candidates = [t0, t1]
          .filter(t => t > 1e-9 && t <= len + 1e-9)
          .sort((a, b) => a - b)
        if (candidates.length > 0) {
          return from.clone().add(unit.clone().multiplyScalar(candidates[0]))
        }
      }
    }

    if (maxAbsX <= 0 && maxAbsY <= 0) return undefined
    // Ray–AABB hit along from→to (slab method in XY around insertion).
    const minX = center.x - maxAbsX
    const maxX = center.x + maxAbsX
    const minY = center.y - maxAbsY
    const maxY = center.y + maxAbsY
    let tEnter = 0
    let tExit = len
    if (Math.abs(unit.x) > 1e-12) {
      const t1 = (minX - from.x) / unit.x
      const t2 = (maxX - from.x) / unit.x
      tEnter = Math.max(tEnter, Math.min(t1, t2))
      tExit = Math.min(tExit, Math.max(t1, t2))
    } else if (from.x < minX || from.x > maxX) {
      return undefined
    }
    if (Math.abs(unit.y) > 1e-12) {
      const t1 = (minY - from.y) / unit.y
      const t2 = (maxY - from.y) / unit.y
      tEnter = Math.max(tEnter, Math.min(t1, t2))
      tExit = Math.min(tExit, Math.max(t1, t2))
    } else if (from.y < minY || from.y > maxY) {
      return undefined
    }
    if (tEnter > tExit || !(tEnter > 1e-9) || tEnter > len + 1e-9) {
      return undefined
    }
    return from.clone().add(unit.clone().multiplyScalar(tEnter))
  }

  /**
   * Computes the dogleg / landing segment points for a leader branch.
   *
   * Length candidates (the longest positive one wins):
   * - per-leader / entity / style `doglegLength`
   * - collinear {@link contentBasePosition} (some DWGs store the far end of
   *   an underline landing there — handle 1549 under `（配焊）`; others only
   *   store the short dogleg end before the text), when the landing runs
   *   under the text or no dogleg length is available — the content base is
   *   the start of the LEFT-side leader, so for a leader attached on the
   *   right without an underline it lies behind the text
   * - far edge of the MText bounds when the side attachment is underlined
   *   (types 5 / 6 / 8) or the style has `extendLeaderToText` — otherwise a
   *   short dogleg under a long CJK label looks missing (handles 2890 / 289F)
   *
   * @param leader Leader branch to evaluate.
   * @returns Dogleg segment points, or `undefined` if not applicable.
   */
  private getDoglegPoints(leader: AcDbMLeaderLeader) {
    if (!this.getResolvedDoglegEnabled()) return undefined
    const start =
      leader.lastLeaderLinePoint ?? leader.landingPoint ?? this._landingPoint
    if (!start) return undefined

    const vector = leader.doglegVector ?? this._doglegVector
    if (vector.lengthSq() === 0) {
      const contentBase = this.contentBasePosition
      if (contentBase && !contentBase.equals(start)) {
        return [start, contentBase.clone()]
      }
      return undefined
    }

    const unit = vector.clone().normalize()
    let along = 0

    const length = leader.doglegLength ?? this.getResolvedDoglegLength()
    if (length != null && length > 0) {
      along = length
    }

    const extendUnderText = this.shouldExtendLandingUnderText(leader)
    const contentBase = this.contentBasePosition
    if (
      contentBase &&
      !contentBase.equals(start) &&
      (extendUnderText || !(along > 0))
    ) {
      // A content base on the other side of the content belongs to another
      // landing (leaders on both sides); only reuse it along this landing.
      const delta = new AcGeVector3d().subVectors(contentBase, start)
      const baseAlong = unit.dot(delta)
      const across = delta.sub(unit.clone().multiplyScalar(baseAlong)).length()
      if (baseAlong > 0 && across <= Math.max(baseAlong, 1) * 1e-6) {
        along = Math.max(along, baseAlong)
      }
    }

    if (extendUnderText) {
      const textAlong = this.getLandingLengthToTextFarEdge(start, unit)
      if (textAlong != null && textAlong > along) {
        along = textAlong
      }
    }

    if (!(along > 0)) return undefined
    return [start, start.clone().add(unit.clone().multiplyScalar(along))]
  }

  /**
   * Whether this landing should continue under the MText (underline
   * attachment types 5 / 6 / 8, or style `extendLeaderToText`).
   */
  private shouldExtendLandingUnderText(leader: AcDbMLeaderLeader) {
    const style = this.getMLeaderStyle()
    if (style?.extendLeaderToText) return true

    const unit = this.getLandingDirection(leader)
    if (!unit) return false

    let type: number | undefined
    if (Math.abs(unit.x) >= Math.abs(unit.y)) {
      const side = unit.x >= 0 ? 1 : -1
      type =
        side > 0
          ? (this.textLeftAttachmentType ?? style?.textLeftAttachmentType)
          : (this.textRightAttachmentType ?? style?.textRightAttachmentType)
    } else {
      // Landing up → text sits above → bottom attachment; landing down → top.
      const side = unit.y >= 0 ? 1 : -1
      type =
        side > 0
          ? (this.bottomTextAttachmentDirection ??
            style?.bottomTextAttachmentType)
          : (this.topTextAttachmentDirection ??
            style?.topTextAttachmentType)
    }
    // 5 bottom underlined, 6 bottom of top line underlined, 8 all underlined.
    return type === 5 || type === 6 || type === 8
  }

  /**
   * Distance from a landing start along `unit` to the far edge of the MText
   * bounds (or the text anchor when bounds are unavailable).
   */
  private getLandingLengthToTextFarEdge(
    start: AcGePoint3d,
    unit: AcGeVector3d
  ) {
    const bounds = this.getMTextBounds()
    if (bounds && bounds.length > 0) {
      let maxAlong = -Infinity
      for (const corner of bounds) {
        const along = unit.dot(new AcGeVector3d().subVectors(corner, start))
        if (along > maxAlong) maxAlong = along
      }
      return maxAlong > 0 ? maxAlong : undefined
    }

    const anchor = this.getContentGripPoint()
    if (!anchor) return undefined
    const along = unit.dot(new AcGeVector3d().subVectors(anchor, start))
    return along > 0 ? along : undefined
  }

  /**
   * Builds arrowhead polyline points from leader-line points.
   *
   * @param points Leader-line points where the first point is treated as tip.
   * @returns Arrowhead points, or `undefined` when no arrowhead is drawable.
   */
  private getArrowheadPoints(points: AcGePoint3d[]) {
    if (!this.isArrowheadVisible() || points.length < 2) return undefined

    const frame = this.getArrowheadFrame(points)
    if (!frame) return undefined

    const size = this.getResolvedArrowheadSize()
    const { tip, unit } = frame
    const baseCenter = tip.clone().add(unit.clone().multiplyScalar(size))
    const halfWidth = size / 6
    const perpendicular = new AcGeVector3d(-unit.y, unit.x, 0)

    const left = baseCenter
      .clone()
      .add(perpendicular.clone().multiplyScalar(halfWidth))
    const right = baseCenter
      .clone()
      .add(perpendicular.clone().multiplyScalar(-halfWidth))
    return [tip, left, right, tip]
  }

  /**
   * Checks whether an arrowhead should be rendered.
   *
   * @returns `true` if arrowhead configuration is visible.
   */
  private isArrowheadVisible() {
    const arrowId = this.getResolvedArrowheadId()
    if (arrowId?.toUpperCase() === '_NONE') return false
    return this.getResolvedArrowheadSize() > 0
  }

  /**
   * Draws one leader line and applies arrow style from MLEADER/MLEADERSTYLE.
   *
   * @param renderer Graphics renderer used to create primitives.
   * @param points Leader-line draw points.
   * @returns One entity or an entity group representing the full leader line.
   */
  private drawLeaderLine(renderer: AcGiRenderer, points: AcGePoint3d[]) {
    const entities: AcGiEntity[] = []
    const linePoints = this.getLeaderLinePointsForDraw(points)
    if (
      linePoints.length >= 3 &&
      this.getResolvedLeaderLineType() === AcDbMLeaderLineType.SplineLeader
    ) {
      // Spline leaders pass through their vertices, like AutoCAD.
      const spline = new AcGeSpline3d(
        linePoints,
        'Uniform',
        Math.min(3, linePoints.length - 1)
      )
      entities.push(renderer.lines(spline.getPoints(64)))
    } else if (linePoints.length >= 2) {
      entities.push(renderer.lines(linePoints))
    }
    const arrow = this.drawArrowhead(renderer, points)
    if (arrow) entities.push(arrow)
    if (entities.length === 0) return undefined
    return entities.length === 1 ? entities[0] : renderer.group(entities)
  }

  /**
   * Resolves leader-line points used for stroke drawing after arrow overlap trim.
   *
   * @param points Original leader polyline points.
   * @returns Trimmed points used to draw the leader stroke.
   */
  private getLeaderLinePointsForDraw(points: AcGePoint3d[]) {
    const trimDistance = this.getArrowheadLeaderLineTrimDistance()
    if (trimDistance <= 0) return points
    return this.trimPolylineStart(points, trimDistance)
  }

  /**
   * Resolves how much of leader start should be trimmed to avoid arrow overlap.
   *
   * @returns Trim distance in drawing units.
   */
  private getArrowheadLeaderLineTrimDistance() {
    if (!this.isArrowheadVisible()) return 0

    const blockTableRecord = this.getResolvedArrowheadBlockTableRecord()
    if (!blockTableRecord) return 0

    const size = this.getResolvedArrowheadSize()
    if (size <= 0) return 0

    const basePoint = blockTableRecord.origin ?? AcGePoint3d.ORIGIN
    let maxX = basePoint.x
    acdbVisitBlock(acdbMeasuredBlocks, blockTableRecord, entity => {
      const extents = entity.geometricExtents
      if (extents.isEmpty()) return
      if (extents.max.x > maxX) maxX = extents.max.x
    })
    return Math.max(0, (maxX - basePoint.x) * size)
  }

  /**
   * Trims the start of a polyline by a given distance.
   *
   * @param points Polyline points.
   * @param trimDistance Distance to trim from the start.
   * @returns Trimmed polyline points.
   */
  private trimPolylineStart(points: AcGePoint3d[], trimDistance: number) {
    if (points.length < 2 || trimDistance <= 0) return points

    let remaining = trimDistance
    for (let i = 0; i < points.length - 1; i++) {
      const start = points[i]
      const end = points[i + 1]
      const segment = end.distanceTo(start)
      if (segment <= 0) continue

      if (remaining < segment) {
        const direction = new AcGeVector3d().subVectors(end, start)
        const newStart = start
          .clone()
          .add(direction.multiplyScalar(remaining / segment))
        return [newStart, ...points.slice(i + 1)]
      }

      remaining -= segment
    }
    return [points[points.length - 1]]
  }

  /**
   * Draws one arrowhead primitive from leader-line points.
   *
   * @param renderer Graphics renderer used to create primitives.
   * @param points Leader-line points where the first point is treated as tip.
   * @returns Arrowhead entity, or `undefined` when no arrowhead is drawable.
   */
  private drawArrowhead(renderer: AcGiRenderer, points: AcGePoint3d[]) {
    if (!this.isArrowheadVisible()) return undefined

    const blockArrow = this.drawArrowheadBlock(renderer, points)
    if (blockArrow) return blockArrow

    const arrowPoints = this.getArrowheadPoints(points)
    if (!arrowPoints) return undefined

    const area = new AcGeArea2d()
    area.add(new AcGePolyline2d(arrowPoints, true))
    const traits = renderer.subEntityTraits
    const originalFillType = traits.fillType
    traits.fillType = {
      solidFill: true,
      patternAngle: 0,
      definitionLines: []
    }
    const entity = renderer.area(area)
    traits.fillType = originalFillType
    return entity
  }

  /**
   * Draws MLeader block content (e.g. circle tag with attribute number).
   *
   * LibreDWG often stores an identity {@link AcDbMLeaderBlockContent.transformationMatrix}
   * while the real placement lives in `position` / `scale` / `rotation`, so the
   * transform is built like an INSERT (matching {@link explodeContent}).
   *
   * Geometry uses {@link AcDbRenderingCache} like INSERT. Attribute values are
   * drawn in WCS as siblings (not pushed through the cache inverse-transform
   * path): that path scaled glyph meshes twice and could clip multi-digit
   * tag numbers down to a single character.
   *
   * @param renderer Graphics renderer used to create primitives.
   * @param delay When true, nested text may defer heavy work.
   * @returns Rendered block content entity, or `undefined`.
   */
  private drawBlockContent(renderer: AcGiRenderer, delay?: boolean) {
    if (!this.shouldDrawBlockContent()) return undefined

    const content = this._blockContent
    if (!content || !this.getBlockContentPosition()) return undefined

    const block = this.getBlockContentTableRecord()
    if (!block) return undefined

    const transform = this.getBlockContentTransform(block)
    const normal = content.normal ?? new AcGeVector3d(this.normal)
    const color = this.getResolvedBlockContentColor()
    const byLayer = color.isByLayer
    const blockColor = this.resolveBlockContentLayerColor(color)
    // The content block color can be ByLayer even when the multileader itself
    // has an explicit color.
    const owner = byLayer
      ? {
          layer: this.layer,
          color,
          lineType: this.lineType,
          lineWeight: this.lineWeight,
          resolvedLayer: this.resolvedLayer,
          resolvedLineType: this.resolvedLineType,
          resolvedLineWeight: this.resolvedLineWeight
        }
      : this

    // Draw the block body (CIRCLE, etc.) without caching. MLeader content
    // blocks are tiny (_TagCircle = one CIRCLE) and caching them interacted
    // badly with the block-line coalesce path when the same renderer had
    // just drawn the leader arrowhead — the circle mesh could be dropped
    // while attribute text still appeared.
    const body = AcDbRenderingCache.instance.draw(
      renderer,
      block,
      blockColor,
      [],
      false,
      transform,
      normal,
      owner
    )

    const attribs = this.createBlockContentAttributeGraphics(
      renderer,
      block,
      transform,
      delay
    )
    if (!body && attribs.length === 0) return undefined
    if (attribs.length === 0) return body
    if (!body) {
      return attribs.length === 1 ? attribs[0] : renderer.group(attribs)
    }
    return renderer.group([body, ...attribs])
  }

  /**
   * Whether block content should be drawn for this multileader.
   */
  private shouldDrawBlockContent() {
    if (!this._blockContent) return false
    return (
      this.contentType === AcDbMLeaderContentType.BlockContent ||
      this.hasBlock === true
    )
  }

  /**
   * Placement of block content: nested CONTEXT position, else entity-level
   * {@link contentBasePosition} / {@link textAnchor} (LibreDWG often omits
   * the nested position while still setting those).
   */
  private getBlockContentPosition(): AcGePoint3d | undefined {
    return (
      this._blockContent?.position ??
      this.contentBasePosition ??
      this.textAnchor
    )
  }

  /**
   * Resolves the block table record used as MLeader content.
   */
  private getBlockContentTableRecord() {
    const content = this._blockContent
    const blockId =
      content?.blockContentId ?? content?.blockHandle ?? this._blockContentId
    if (!blockId) return undefined
    try {
      return this.database.tables.blockTable.getIdAt(blockId)
    } catch {
      return undefined
    }
  }

  /**
   * Builds the OCS INSERT-style transform for block content placement,
   * composed like {@link AcDbBlockReference.blockTransform}.
   *
   * @param block Block table record providing the base point.
   * @returns Transform from block-local space to OCS.
   */
  private getBlockContentTransform(block: {
    origin?: AcGePoint3d
  }): AcGeMatrix3d {
    const content = this._blockContent!
    const position = this.getBlockContentPosition()!
    const scale = content.scale ?? new AcGeVector3d(1, 1, 1)
    const rotation = content.rotation ?? 0
    const basePoint = block.origin ?? AcGePoint3d.ORIGIN

    const mBase = new AcGeMatrix3d().makeTranslation(
      -basePoint.x,
      -basePoint.y,
      -basePoint.z
    )
    const mScale = new AcGeMatrix3d().makeScale(scale.x, scale.y, scale.z)
    const mRot = new AcGeMatrix3d().makeRotationZ(rotation)
    const mInsert = new AcGeMatrix3d().makeTranslation(
      position.x,
      position.y,
      position.z
    )
    return new AcGeMatrix3d()
      .multiplyMatrices(mInsert, mRot)
      .multiply(mScale)
      .multiply(mBase)
  }

  /**
   * Resolves the color used when drawing block content (ByBlock → entity).
   */
  private getResolvedBlockContentColor() {
    return this.getOwnBlockContentColor() ?? this.resolvedBlockColor
  }

  /**
   * Resolves a ByLayer block content color against the effective layer of this
   * multileader, which is the layer of the outer reference on layer 0.
   */
  private resolveBlockContentLayerColor(color: AcCmColor): AcCmColor {
    if (color.isByLayer) {
      const layerColor = this.resolvedLayer?.color
      if (layerColor?.RGB != null) return layerColor
    }
    return color
  }

  /**
   * Color set for the block content, `undefined` when it is ByBlock and the
   * content takes the color of the multileader.
   */
  private getOwnBlockContentColor() {
    const contentColor = this._blockContent?.color ?? this._blockContentColor
    const styleColor = this.getMLeaderStyle()?.blockColor
    const candidate = contentColor ?? styleColor
    return candidate?.isByBlock ? undefined : candidate
  }

  /**
   * Creates WCS attribute graphics for non-constant ATTDEFs in the content
   * block, applying {@link blockAttributes} text overrides (e.g. tag number).
   *
   * Renders via {@link AcGiRenderer.mtext} directly (width 0 = no soft wrap)
   * so multi-digit tag numbers stay on one line. Going through
   * {@link AcDbRenderingCache}'s WCS→block-local inverse scaled glyph meshes
   * and could leave only the first digit visible inside the circle.
   *
   * @param renderer Graphics renderer used to create primitives.
   * @param block Content block table record.
   * @param _transform Block-local → OCS transform (kept for call-site symmetry).
   * @param delay When true, nested text may defer heavy work.
   * @returns Attribute drawables already placed in WCS.
   */
  private createBlockContentAttributeGraphics(
    renderer: AcGiRenderer,
    block: { newIterator: () => Iterable<AcDbEntity> },
    _transform: AcGeMatrix3d,
    delay?: boolean
  ): AcGiEntity[] {
    const attribs: AcGiEntity[] = []
    const content = this._blockContent
    const position = this.getBlockContentPosition()
    if (!content || !position) return attribs
    const scaleX = Math.abs(content.scale?.x ?? 1) || 1
    const color = this.getResolvedBlockContentColor()
    const traits = renderer.subEntityTraits
    const savedColor = traits.color
    const savedIsByLayer = traits.isColorByLayer
    traits.color = color
    traits.isColorByLayer = color.isByLayer

    let inlineByBlockAttribute = false
    try {
      let attdefIndex = 0
      for (const entity of block.newIterator()) {
        if (!(entity instanceof AcDbAttributeDefinition)) continue
        if (
          entity.isInvisible ||
          entity.isConst ||
          entity.isConstMTextAttribute
        ) {
          continue
        }
        const override = this.findBlockAttributeOverride(entity, attdefIndex)
        attdefIndex++
        const text = override?.text ?? entity.textString
        if (text == null || text === '') continue
        const hasInlineColor = acdbHasInlineByBlockColor(text)
        inlineByBlockAttribute ||= hasInlineColor

        const height = entity.height * scaleX
        // Balloon tags sit in the circle: MiddleCenter at the block insertion
        // (CIRCLE center) keeps multi-digit numbers inside the ring better than
        // the ATTDEF's BaselineCenter at y = -1.5.
        const styleName = entity.styleName
        const textStyle = this.database.tables.textStyleTable.resolveAt(styleName)

        const mtextData: AcGiMTextData = {
          text,
          height,
          // 0 = AutoCAD-style auto width (no soft wrap). Positive widths were
          // clipping two-digit tag numbers down to a single glyph.
          width: 0,
          position: position.clone(),
          rotation: entity.rotation + (content.rotation ?? 0),
          attachmentPoint: AcGiMTextAttachmentPoint.MiddleCenter
        }
        const style = textStyle?.textStyle ?? this.getTextStyle()
        attribs.push(
          acdbDrawWithByBlockColor(
            renderer,
            this.resolveBlockContentLayerColor(color),
            hasInlineColor,
            () => renderer.mtext(mtextData, style, delay)
          )
        )
      }
    } finally {
      traits.color = savedColor
      traits.isColorByLayer = savedIsByLayer
    }
    acdbTrackReferenceLayer(this, {
      color: attribs.length > 0 && !this.getOwnBlockContentColor(),
      layer: color.isByLayer && inlineByBlockAttribute
    })
    return attribs
  }

  /**
   * Finds the attribute override for one ATTDEF by handle id or index.
   */
  private findBlockAttributeOverride(
    attdef: AcDbAttributeDefinition,
    attdefIndex: number
  ): AcDbMLeaderBlockAttribute | undefined {
    const overrides = this._blockAttributes
    if (overrides.length === 0) return undefined
    const id = attdef.objectId?.toUpperCase()
    if (id) {
      const byId = overrides.find(
        item => item.id != null && item.id.toUpperCase() === id
      )
      if (byId) return byId
    }
    const byOneBased = overrides.find(item => item.index === attdefIndex + 1)
    if (byOneBased) return byOneBased
    const byZeroBased = overrides.find(item => item.index === attdefIndex)
    if (byZeroBased) return byZeroBased
    if (overrides.length === 1 && attdefIndex === 0) return overrides[0]
    return undefined
  }

  /**
   * Builds a WCS {@link AcDbAttribute} from an ATTDEF plus optional override.
   *
   * @param attdef Attribute definition inside the content block.
   * @param override Optional text/width override from the multileader.
   * @param transform Block-local → OCS transform.
   * @returns Attribute ready for {@link AcDbAttribute.worldDraw}, or undefined.
   */
  private createBlockContentAttribute(
    attdef: AcDbAttributeDefinition,
    override: AcDbMLeaderBlockAttribute | undefined,
    transform: AcGeMatrix3d
  ): AcDbAttribute | undefined {
    const text = override?.text ?? attdef.textString
    if (text == null) return undefined

    const content = this._blockContent!
    const scaleX = Math.abs(content.scale?.x ?? 1) || 1
    const attrib = new AcDbAttribute()
    attrib.database = this.database
    attrib.setPropertiesFrom(attdef)
    attrib.tag = attdef.tag
    attrib.textString = text
    attrib.styleName = attdef.styleName
    attrib.height = attdef.height * scaleX
    attrib.rotation = attdef.rotation + (content.rotation ?? 0)
    attrib.oblique = attdef.oblique
    attrib.widthFactor = attdef.widthFactor
    attrib.horizontalMode = attdef.horizontalMode
    attrib.verticalMode = attdef.verticalMode
    attrib.isInvisible = attdef.isInvisible
    attrib.lockPositionInBlock = attdef.lockPositionInBlock
    attrib.position = attdef.position.clone().applyMatrix4(transform)
    if (attdef.hasAlignmentPoint) {
      attrib.alignmentPoint = attdef.alignmentPoint
        .clone()
        .applyMatrix4(transform)
      attrib.hasAlignmentPoint = true
    } else {
      attrib.alignmentPoint = attrib.position.clone()
      attrib.hasAlignmentPoint = false
    }
    if (content.color && !content.color.isByBlock) {
      attrib.color = content.color
    } else if (!attrib.color.isByBlock && !attrib.color.isByLayer) {
      // Keep ATTDEF's explicit color.
    } else {
      attrib.color = this.getResolvedBlockContentColor()
    }
    return attrib
  }

  /**
   * Attaches WCS attributes to an exploded block-content INSERT.
   */
  private attachBlockContentAttributes(
    insert: AcDbBlockReference,
    block: { newIterator: () => Iterable<AcDbEntity>; origin?: AcGePoint3d }
  ) {
    const transform = this.getBlockContentTransform(block)
    let attdefIndex = 0
    for (const entity of block.newIterator()) {
      if (!(entity instanceof AcDbAttributeDefinition)) continue
      if (entity.isInvisible || entity.isConst || entity.isConstMTextAttribute) {
        continue
      }
      const override = this.findBlockAttributeOverride(entity, attdefIndex)
      attdefIndex++
      const attrib = this.createBlockContentAttribute(entity, override, transform)
      if (attrib) insert.appendAttributes(attrib)
    }
  }

  /**
   * Draws arrowhead by rendering entities from referenced arrow block record.
   *
   * @param renderer Graphics renderer used to create primitives.
   * @param points Leader-line points where the first point is treated as tip.
   * @returns Rendered block-based arrowhead entity, or `undefined`.
   */
  private drawArrowheadBlock(renderer: AcGiRenderer, points: AcGePoint3d[]) {
    const blockTableRecord = this.getResolvedArrowheadBlockTableRecord()
    if (!blockTableRecord) return undefined

    const frame = this.getArrowheadFrame(points)
    if (!frame) return undefined

    const { tip, unit } = frame
    const size = this.getResolvedArrowheadSize()
    const angle = Math.atan2(unit.y, unit.x)
    const basePoint = blockTableRecord.origin ?? AcGePoint3d.ORIGIN

    const mBase = new AcGeMatrix3d().makeTranslation(
      -basePoint.x,
      -basePoint.y,
      -basePoint.z
    )
    const mScale = new AcGeMatrix3d().makeScale(size, size, size)
    const mRot = new AcGeMatrix3d().makeRotationZ(angle)
    const mInsert = new AcGeMatrix3d().makeTranslation(tip.x, tip.y, tip.z)
    const transform = new AcGeMatrix3d()
      .multiplyMatrices(mInsert, mRot)
      .multiply(mScale)
      .multiply(mBase)

    return AcDbRenderingCache.instance.draw(
      renderer,
      blockTableRecord,
      this.resolvedBlockColor,
      [],
      true,
      transform,
      new AcGeVector3d(this.normal),
      this
    )
  }

  /**
   * Resolves tip point and direction for arrowhead placement.
   *
   * @param points Leader-line points where the first point is treated as tip.
   * @returns Tip and normalized direction, or `undefined` when unavailable.
   */
  private getArrowheadFrame(points: AcGePoint3d[]) {
    if (points.length < 2) return undefined

    const tip = points[0]
    const next = points.find(point => !point.equals(tip))
    if (!next) return undefined

    const direction = new AcGeVector3d().subVectors(next, tip)
    if (direction.lengthSq() === 0) return undefined

    return {
      tip,
      unit: direction.normalize()
    }
  }

  /**
   * Resolves the effective arrowhead id.
   *
   * @returns Arrowhead id used for rendering.
   */
  private getResolvedArrowheadId() {
    const styleArrowId = this.getMLeaderStyle()?.arrowSymbolId
    return this.arrowheadId ?? styleArrowId
  }

  /**
   * Resolves arrowhead block record by Arrowhead ID handle.
   *
   * @returns Arrowhead block table record, or `undefined` when not found.
   */
  private getResolvedArrowheadBlockTableRecord() {
    const arrowId = this.getResolvedArrowheadId()
    if (!arrowId) return undefined
    return this.database.tables.blockTable.getIdAt(arrowId)
  }

  /**
   * Base (non-annotative) arrowhead size from entity / style overrides.
   */
  private getBaseArrowheadSize() {
    const style = this.getMLeaderStyle()
    const styleArrowSize = style?.arrowSize ?? style?.scale
    return (
      this.arrowheadSize ??
      this.contentScale ??
      styleArrowSize ??
      this.getBaseTextHeight()
    )
  }

  /**
   * Resolves the effective arrowhead size (annotative when drawing).
   *
   * @returns Arrowhead size used for rendering.
   */
  private getResolvedArrowheadSize() {
    if (this._drawPresentation) return this._drawPresentation.arrowheadSize
    return this.getBaseArrowheadSize()
  }

  /**
   * Base (non-annotative) text height from entity / style overrides.
   */
  private getBaseTextHeight() {
    const styleTextHeight = this.getMLeaderStyle()?.textHeight
    if (this.textHeight > 0) return this.textHeight
    if (styleTextHeight != null && styleTextHeight > 0) return styleTextHeight
    return 2.5
  }

  /**
   * Resolves renderable MText content using entity content first, with style fallback.
   *
   * @returns Renderable text payload, or `undefined` when unavailable.
   */
  private getRenderableMTextContent() {
    if (this._mtextContent) {
      return {
        text: this._mtextContent.text,
        anchorPoint: this._mtextContent.anchorPoint
      }
    }

    const defaultText = this.getMLeaderStyle()?.defaultMTextContents
    const anchorPoint =
      this.textAnchor ?? this.contentBasePosition ?? this._landingPoint
    if (!defaultText || !anchorPoint) return undefined
    return {
      text: defaultText,
      anchorPoint
    }
  }

  /**
   * Computes render width for current MText content.
   *
   * AutoCAD/GstarCAD treat MLeader `textWidth` of `0` as an auto-sized box
   * (no soft wrap). Inventing a `length × height` wrap column here made CJK
   * labels such as `（配焊）` break mid-token when TrueType advances exceed the
   * estimate (handle 1549). Keep width `0` so the MTEXT renderer lays out a
   * single unwrapped line; only a positive declared width is a wrap column.
   *
   * @param _text Source MText content string (unused when width is auto).
   * @param _textHeight Effective text height (unused when width is auto).
   * @returns Explicit wrap width, or `0` for AutoCAD-style auto width.
   */
  private getMTextRenderWidth(_text: string, _textHeight: number) {
    return this._textWidth > 0 ? this._textWidth : 0
  }

  /**
   * Resolves the referenced MLeader style object.
   *
   * @returns Resolved style object or `undefined` when not available.
   */
  private getMLeaderStyle(): AcDbMLeaderStyle | undefined {
    let database
    try {
      database = this.database
    } catch {
      // Detached entity without a working database: no style to resolve.
      return undefined
    }
    const dictionary = database.objects.mleaderStyle
    const styleId = (this.mleaderStyleId || this.leaderStyleId)?.trim()
    if (styleId) {
      const style = dictionary.getIdAt(styleId)
      if (style) return style

      // Fallback: native DXF may key styles by handle before the named
      // dictionary rewires ownerId, so getIdAt can miss. Scan entries by id.
      const normalized = styleId.toUpperCase()
      for (const [, candidate] of dictionary.entries()) {
        if (candidate.objectId?.toUpperCase() === normalized) {
          return candidate
        }
      }

      const byDb = database.getObjectById(styleId)
      if (byDb instanceof AcDbMLeaderStyle) return byDb
    }

    return this.getDefaultMLeaderStyle()
  }

  /**
   * Resolves the default MLEADER style from CMLEADERSTYLE, with first-entry fallback.
   *
   * @returns Default style object or `undefined` when style dictionary is empty.
   */
  private getDefaultMLeaderStyle() {
    const bySysVar = this.resolveMLeaderStyleByName(
      this.getDefaultMLeaderStyleName()
    )
    if (bySysVar) return bySysVar

    return this.database.objects.mleaderStyle.newIterator().toArray()[0]
  }

  /**
   * Resolves one MLEADER style by style name (dictionary key) or object ID.
   *
   * @param styleName Style name or object id candidate.
   * @returns Matching style object, or `undefined` when not found.
   */
  private resolveMLeaderStyleByName(styleName: string | undefined) {
    const rawName = styleName?.trim()
    if (!rawName) return undefined

    const dictionary = this.database.objects.mleaderStyle
    const directByName = dictionary.getAt(rawName)
    if (directByName) return directByName

    const directById = dictionary.getIdAt(rawName)
    if (directById) return directById

    const normalizedStyleName = rawName.toUpperCase()
    for (const [name, style] of dictionary.entries()) {
      if (name.toUpperCase() === normalizedStyleName) {
        return style
      }
    }

    return undefined
  }

  /**
   * Resolves current CMLEADERSTYLE value with a stable default fallback.
   *
   * @returns Preferred default style name.
   */
  private getDefaultMLeaderStyleName() {
    try {
      return this.database.cmleaderstyle || DEFAULT_MLEADER_STYLE
    } catch {
      return DEFAULT_MLEADER_STYLE
    }
  }

  /**
   * Resolves text style name considering entity values, ids and style fallback.
   *
   * @returns Resolved text style name, or `undefined` when unresolved.
   */
  private getResolvedTextStyleName() {
    const textStyleTable = this.database.tables.textStyleTable
    const styleIdFromStyle = this.getMLeaderStyle()?.textStyleId
    const styleNameFromStyleId = styleIdFromStyle
      ? textStyleTable.getIdAt(styleIdFromStyle)?.name
      : undefined

    const styleNameFromEntityId = this.textStyleId
      ? textStyleTable.getIdAt(this.textStyleId)?.name
      : undefined

    if (this.textStyleName) {
      const byName = textStyleTable.getAt(this.textStyleName)
      if (byName?.name) return byName.name
      const byId = textStyleTable.getIdAt(this.textStyleName)
      if (byId?.name) return byId.name
    }

    if (styleNameFromEntityId) return styleNameFromEntityId

    return styleNameFromStyleId
  }

  /**
   * Resolves the text style used by renderer-side MText drawing.
   *
   * @returns A valid text style object.
   */
  private getTextStyle(): AcGiTextStyle {
    const style = this.database.tables.textStyleTable.resolveAt(
      this.getResolvedTextStyleName()
    )

    if (!style) {
      throw new Error('No valid text style found in text style table.')
    }
    return style.textStyle
  }

  /**
   * Marks a style property as overridden by this entity (DXF group 90).
   */
  private setPropertyOverride(mask: number) {
    this._propertyOverrideFlag = (this._propertyOverrideFlag ?? 0) | mask
  }

  /**
   * Resolves effective leader-line color by override-flag and style rules.
   *
   * @returns Effective leader-line color.
   */
  private getResolvedLeaderLineColor() {
    return this.getResolvedComponentColor(
      this.leaderLineColor,
      this.getMLeaderStyle()?.leaderLineColor,
      MLEADER_OVERRIDE_LEADER_LINE_COLOR
    )
  }

  /**
   * Resolves effective leader-line geometry type.
   *
   * @returns Effective leader-line type.
   */
  private getResolvedLeaderLineType() {
    const styleLineType = this.getMLeaderStyle()?.leaderLineType
    return this.getResolvedStyleDrivenValue(
      this.leaderLineType,
      styleLineType,
      MLEADER_OVERRIDE_LEADER_LINE_TYPE
    ) as AcDbMLeaderLineType
  }

  /**
   * Resolves effective leader-line linetype id/handle.
   *
   * @returns Effective linetype id, or `undefined` when not available.
   */
  private getResolvedLeaderLineTypeId() {
    return this.getResolvedStyleDrivenValue(
      this.leaderLineTypeId,
      this.getMLeaderStyle()?.leaderLineTypeId,
      MLEADER_OVERRIDE_LEADER_LINE_TYPE_ID
    )
  }

  /**
   * Resolves renderer linetype style for leader lines.
   *
   * @returns User-specified renderer linetype style, or `undefined`.
   */
  private getResolvedLeaderLineStyle() {
    const lineTypeId = this.getResolvedLeaderLineTypeId()
    if (!lineTypeId) return undefined

    const lineTypeRecord =
      this.database.tables.linetypeTable.getIdAt(lineTypeId)
    if (!lineTypeRecord) return undefined

    return {
      type: 'UserSpecified' as AcGiStyleType,
      ...lineTypeRecord.linetype
    }
  }

  /**
   * Resolves effective leader-line weight by override-flag and style rules.
   *
   * @returns Effective line weight, or `undefined`.
   */
  private getResolvedLeaderLineWeight() {
    const styleLineWeight = this.getMLeaderStyle()?.leaderLineWeight
    const lineWeight = this.getResolvedStyleDrivenValue(
      this.leaderLineWeight,
      styleLineWeight,
      MLEADER_OVERRIDE_LEADER_LINE_WEIGHT
    )
    if (lineWeight == null) return undefined
    return lineWeight as AcGiLineWeight
  }

  /**
   * Resolves whether dogleg drawing is effectively enabled.
   *
   * @returns Effective dogleg-enabled state.
   */
  private getResolvedDoglegEnabled() {
    const style = this.getMLeaderStyle()
    // Style landing drawing requires both enableLanding and enableDogleg;
    // style.doglegEnabled is only an alias for enableDogleg.
    const styleEnabled = style
      ? style.enableLanding && style.enableDogleg
      : undefined
    return this.getResolvedStyleDrivenValue(
      this.doglegEnabled,
      styleEnabled,
      MLEADER_OVERRIDE_DOGLEG_ENABLED
    )
  }

  /**
   * Resolves effective dogleg length by override-flag and style rules.
   *
   * @returns Effective dogleg length.
   */
  private getResolvedDoglegLength() {
    const styleLength = this.getMLeaderStyle()?.doglegLength
    return this.getResolvedStyleDrivenValue(
      this.doglegLength,
      styleLength,
      MLEADER_OVERRIDE_DOGLEG_LENGTH
    )
  }

  /**
   * Resolves effective text color by override-flag and style rules.
   *
   * @returns Effective text color.
   */
  private getResolvedTextColor() {
    return this.getResolvedComponentColor(
      this.textColor,
      this.getMLeaderStyle()?.textColor,
      MLEADER_OVERRIDE_TEXT_COLOR
    )
  }

  /**
   * Resolves effective component color from entity raw value and style fallback.
   *
   * @param rawEntityColor Raw DXF color value stored on the entity.
   * @param styleColor Style-level fallback color.
   * @param overrideFlagMask Property-override flag mask for this component.
   * @returns Effective color used for rendering and trait application.
   */
  private getResolvedComponentColor(
    entityColor: AcCmColor | undefined,
    styleColor: AcCmColor | undefined,
    overrideFlagMask: number
  ) {
    if (!entityColor) return styleColor

    // Explicit ACI / true-color on the MULTILEADER entity is authoritative.
    // AutoCAD writes context/common raw colors even when the matching
    // property-override bit is clear, and those flags are unreliable
    // (ezdxf ignores them for rendering). Prefer the entity color so yellow /
    // green MText is not replaced by a ByBlock style fallback (white).
    if (!entityColor.isByBlock && !entityColor.isByLayer) {
      return entityColor
    }

    const overrideEnabled = this.isPropertyOverrideEnabled(overrideFlagMask)
    if (overrideEnabled === true) return entityColor
    if (overrideEnabled === false) return styleColor ?? entityColor

    // Entity is ByBlock/ByLayer and override flag is absent: prefer style.
    return styleColor ?? entityColor
  }

  /**
   * Resolves effective value using override-flag and style fallback rules.
   *
   * @typeParam T Value type.
   * @param entityValue Value stored on the entity.
   * @param styleValue Value provided by style.
   * @param overrideFlagMask Property-override flag mask for this component.
   * @returns Effective resolved value.
   */
  private getResolvedStyleDrivenValue<T>(
    entityValue: T | undefined,
    styleValue: T | undefined,
    overrideFlagMask: number
  ) {
    const overrideEnabled = this.isPropertyOverrideEnabled(overrideFlagMask)
    if (overrideEnabled === true) return entityValue ?? styleValue
    if (overrideEnabled === false) return styleValue ?? entityValue
    return styleValue ?? entityValue
  }

  /**
   * Checks whether a specific property-override bit is enabled.
   *
   * @param flagMask Bit mask for the property being queried.
   * @returns `true` if enabled, `false` if disabled, or `undefined` when flag is absent.
   */
  private isPropertyOverrideEnabled(flagMask: number) {
    if (this.propertyOverrideFlag == null) return undefined
    return (this.propertyOverrideFlag & flagMask) !== 0
  }

  /**
   * Applies color traits while preserving original values for reset.
   *
   * ByLayer / ByBlock component colors must be resolved to a concrete swatch
   * before they reach the renderer. Leaving an unresolved ByLayer
   * {@link AcCmColor} on the traits makes
   * {@link AcGiContext.resolveSubEntityTraitsRgb} fall back to white, which is
   * why ByLayer MULTILEADER lines on a green layer (e.g. handles 35F9B /
   * 24F18) painted ACI 7 instead of the layer color. ByBlock keeps the
   * entity color already stored by {@link worldDraw}.
   *
   * @param traits Renderer traits object to mutate.
   * @param color Effective component color to apply.
   * @param originalColor Original trait color value.
   * @param originalIsColorByLayer Original trait ByLayer provenance.
   * @returns `void`.
   */
  private applyColorTraits(
    traits: AcGiRenderer['subEntityTraits'],
    color: AcCmColor | undefined,
    originalColor: AcGiRenderer['subEntityTraits']['color'],
    originalIsColorByLayer: boolean | undefined
  ) {
    traits.color = originalColor
    traits.isColorByLayer = originalIsColorByLayer
    if (!color) return

    if (color.isByLayer) {
      const layerColor = this.getLayerColor()?.clone()
      if (layerColor) {
        this.applyTraitsColor(traits, layerColor, true)
      }
      return
    }

    if (color.isByBlock) {
      // Top-level ByBlock (no INSERT owner) displays as ACI 7 / canvas
      // foreground. Leaving traits untouched kept the prior leader-line
      // swatch and let `\C0;` MText bake literal white from the ByBlock
      // fallback RGB, which is invisible on paper space.
      this.applyTraitsColor(traits, new AcCmColor().setForeground())
      return
    }

    this.applyTraitsColor(traits, color)
  }

  /**
   * Applies line style traits when resolved values are available.
   *
   * @param traits Renderer traits object to mutate.
   * @param lineType Resolved linetype style.
   * @param lineWeight Resolved line weight.
   * @returns `void`.
   */
  private applyLineTraits(
    traits: AcGiRenderer['subEntityTraits'],
    lineType: AcGiRenderer['subEntityTraits']['lineType'] | undefined,
    lineWeight: AcGiLineWeight | undefined
  ) {
    if (lineType) {
      traits.lineType = lineType
    }
    if (lineWeight != null) {
      traits.lineWeight = lineWeight
    }
  }
}
