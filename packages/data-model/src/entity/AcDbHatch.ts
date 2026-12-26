import {
  AcCmColor,
  AcCmColorMethod,
  AcCmColorUtil,
  AcCmTransparency
} from '@mlightcad/common'
import {
  AcGeArea2d,
  type AcGeBoundaryEdgeType,
  AcGeBox3d,
  AcGeCircArc2d,
  AcGeEllipseArc2d,
  AcGeIndexNode,
  AcGeIntersectPrimitive,
  AcGeLine2d,
  AcGeLoop2d,
  AcGeLoop2dType,
  AcGeMatrix2d,
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGePolyline2d,
  AcGeSpline3d,
  AcGeTol,
  acgeTransformOcsPointToWcs,
  acgeTransformWcsPointToOcs,
  acgeTransformWcsVectorToOcs,
  AcGeVector3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import {
  AcGiHatchPatternLine,
  AcGiRenderer
} from '@mlightcad/graphic-interface'

import { AcDbDxfCode } from '../base/AcDbDxfCode.js'
import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type { AcDbIdMapping } from '../base/AcDbIdMapping.js'
import type { AcDbObjectId } from '../base/AcDbObject.js'
import { AcDbResultBuffer } from '../base/AcDbResultBuffer.js'
import type { AcDbDatabase } from '../database/AcDbDatabase.js'
import { AcDbSystemVariables } from '../database/AcDbSystemVariables.js'
import { AcDbSysVarManager } from '../database/AcDbSysVarManager.js'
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
  acdbResolveAnnotationScaleDrawInfo,
  acdbSetAnnotative
} from '../misc/AcDbAnnotationScale.js'
import {
  acdbIsSolidHatchPatternName,
  DEFAULT_GRADIENT_HATCH_NAME,
  HATCH_BACKGROUND_COLOR_APP,
  HATCH_PATTERN_SOLID,
  HATCH_PATTERN_USER
} from '../misc/AcDbConstants.js'
import { acdbDrawTessellateOptions } from '../misc/AcDbDrawTessellate.js'
import {
  acdbDecodeMLeaderStyleRawColor,
  acdbEncodeMLeaderStyleRawColor
} from '../misc/AcDbMLeaderStyleColorCodec.js'
import { AcDbOsnapMode } from '../misc/AcDbOsnapMode.js'
import { AcDbPredefinedAcadIsoPat } from '../misc/pat/AcDbPatPredefined.js'
import { AcDbHatchScaleContextData } from '../object/AcDbHatchScaleContextData.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'
import {
  acdbCreateProperty,
  acdbVector3dProperties
} from './AcDbEntityPropertyHelpers.js'
import {
  acdbForEachGripIndex,
  acdbMovePolyline2dVertexAt,
  acdbMoveStretchPointsViaGrips
} from './AcDbGripHelpers.js'
import { acdbHatchBoundaryEdgesFromEntity } from './acdbHatchBoundaryEdgesFromEntity.js'
import { acdbTessellateHatchPattern } from './AcDbHatchPatternHelpers.js'
import { acdbIntersectPrimitivesFromAreaLoops } from './AcDbIntersectHelpers.js'
import { AcDbLine } from './AcDbLine.js'
import {
  acdbCollectPolyline2dSegmentOsnapPoints,
  acdbPickNearestOsnapPoint
} from './AcDbOsnapHelpers.js'
import { AcDbPoint } from './AcDbPoint.js'

/**
 * Defines the type of hatch pattern.
 */
export enum AcDbHatchPatternType {
  /**
   * A user-defined pattern provides a direct method to define a simple hatch pattern using a specified
   * hatch entity linetype. The definition data for user-defined hatch pattern include angle, space and
   * double. "Angle" specifies an angle for the hatch pattern relative to the X axis of the hatch plane
   * in OCS. "Space" defines the vertical distance between two consecutive pattern lines. "Double"
   * specifies that a second set of lines is to be drawn at 90 degrees to the original lines. When
   * specifying a user-defined hatch pattern, you don't need to set the pattern name. AutoCAD designates
   * a default pattern name "U" for all user-defined patterns.
   */
  UserDefined = 0,
  /**
   * A predefined pattern type allows you to select a hatch pattern from the AutoCAD standard hatch
   * pattern file acad.pat in the "support" directory. The file contains many predefined hatch patterns,
   * including ANGLE, ANSI31, BRICK, CLAY, etc. When you use a predefined pattern, you can also specify
   * a scale and angle in order to modify the hatch's appearance. Solid fill is a new predefined pattern
   * type that enables the application to fill in the hatch area with a specified color. The reserved
   * name for this new pattern is "SOLID." SOLID does not appear in the file acad.pat because it has no
   * definition data. To specify a solid, use the keyword "SOLID".
   */
  Predefined = 1,
  /**
   * A custom-defined pattern type stores the pattern in its own PAT file, in which the name of the
   * hatch pattern must match the name of the file. For instance, you must store the TEST hatch pattern
   * in a file named test.pat, and the file must be located in the ACAD search path. When you use a
   * custom-defined pattern, you can also specify a scale and angle in order to modify the hatch's
   * appearance.
   */
  Custom = 2
}

/**
 * Defines the hatch style for determining which areas to hatch.
 */
export enum AcDbHatchStyle {
  /**
   * Normal hatch style will hatch inward from the outer loop. If it encounters an internal intersection,
   * it turns off hatching until it encounters another intersection. Thus, areas separated from the
   * outside of the hatched area by an odd number of intersections are hatched, while areas separated by
   * an even number of intersections are not.
   */
  Normal = 0,
  /**
   * Outer hatch style will hatch inward from the outer loop. It turns off hatching if it encounters an
   * intersection and does not turn it back on. Because this process starts from both ends of each hatch
   * line, only the outmost level of the structure is hatched, and the internal structure is left blank.
   */
  Outer = 1,
  /**
   * Ignore hatch style will hatch inward from the outer loop and ignores all internal loops.
   */
  Ignore = 2
}

export enum AcDbHatchObjectType {
  /**
   * Indicates that the object is currently a classic hatch
   */
  HatchObject = 0,
  /**
   * Indicates that the object is currently a color gradient
   */
  GradientObject = 1
}

export type AcDbGradientName =
  | 'LINEAR'
  | 'CYLINDER'
  | 'INVCYLINDER'
  | 'SPHERICAL'
  | 'INVSPHERICAL'
  | 'HEMISPHERICAL'
  | 'INVHEMISPHERICAL'
  | 'CURVED'
  | 'INVCURVED'

/**
 * Defines the gradient pattern type for hatch.
 */
export enum AcDbGradientPatternType {
  /**
   * Indicates that the gradient name refers to one of the predefined gradient patterns
   */
  PreDefinedGradient = 0,
  /**
   * Indicates that the gradient name refers to one of the user-defined gradient patterns.
   */
  UserDefinedGradient = 1
}

/**
 * Represents a hatch entity in AutoCAD.
 *
 * A hatch is a 2D geometric object that fills an area with a pattern of lines, dots, or other shapes.
 * Hatches are commonly used to represent materials, textures, or to distinguish different areas in drawings.
 *
 * @example
 * ```typescript
 * // Create a hatch entity
 * const hatch = new AcDbHatch();
 * hatch.patternName = "ANSI31";
 * hatch.patternType = AcDbHatchPatternType.Predefined;
 * hatch.patternScale = 1.0;
 * hatch.patternAngle = 0;
 * hatch.hatchStyle = AcDbHatchStyle.Normal;
 *
 * // Add a loop to define the hatch boundary
 * const loop = new AcGeLoop2d();
 * loop.add(new AcGePoint2d(0, 0));
 * loop.add(new AcGePoint2d(10, 0));
 * loop.add(new AcGePoint2d(10, 5));
 * loop.add(new AcGePoint2d(0, 5));
 * hatch.add(loop);
 *
 * // Access hatch properties
 * console.log(`Pattern name: ${hatch.patternName}`);
 * console.log(`Pattern scale: ${hatch.patternScale}`);
 * ```
 */
export class AcDbHatch extends AcDbEntity {
  /** The entity type name */
  static override typeName: string = 'Hatch'

  override get dxfTypeName() {
    return 'HATCH'
  }

  /** The underlying geometric area object */
  private _geo: AcGeArea2d
  /**
   * Cached result of {@link buildAreasFromLoops}. Cleared when loops change
   * (`add`, `transformBy`, grip edits).
   */
  private _areasFromLoopsCache: AcGeArea2d[] | null = null
  /** The flag to indicate whether the hatch object is configured for solid fill */
  private _isSolidFill: boolean
  /** The elevation (Z-coordinate) of the hatch plane */
  private _elevation: number
  /** Extrusion direction / plane normal (DXF group 210). */
  private _normal = new AcGeVector3d(0, 0, 1)
  /** The definition lines for the hatch pattern */
  private _definitionLines: AcGiHatchPatternLine[]
  /** Whether current definition lines were generated from a predefined PAT entry. */
  private _definitionLinesAutoGenerated: boolean
  /** Pattern name used for the current auto-generated definition lines. */
  private _definitionLinesPatternName: string
  /** Pattern scale used for the current auto-generated definition lines. */
  private _definitionLinesPatternScale: number
  /** The name of the hatch pattern */
  private _patternName: string
  /** Whether the pattern name was assigned explicitly instead of coming from HPNAME. */
  private _patternNameSet: boolean
  /** The type of hatch pattern */
  private _patternType: AcDbHatchPatternType
  /** The angle of the hatch pattern in radians */
  private _patternAngle: number
  /** Whether the pattern angle was assigned explicitly instead of coming from HPANG. */
  private _patternAngleSet: boolean
  /** The scale factor for the hatch pattern */
  private _patternScale: number
  /** Whether the pattern scale was assigned explicitly instead of coming from HPSCALE. */
  private _patternScaleSet: boolean
  /** Whether this hatch is associated with its defining boundary objects. */
  private _associative: boolean
  /** Whether associativity was assigned explicitly instead of coming from HPASSOC. */
  private _associativeSet: boolean
  /**
   * Per-boundary-path soft pointers to source boundary entities (DXF 97/330).
   * Parallel to {@link _geo}.loops — one entry per path, possibly empty.
   */
  private _pathSourceIds: AcDbObjectId[][]
  /**
   * DXF group 92 boundary-path flags, parallel to {@link _geo}.loops.
   * `undefined` means the loop was created in memory and has no stored flag.
   */
  private _loopFlags: Array<number | undefined>
  /** Optional background color for hatch patterns. */
  private _backgroundColor?: AcCmColor
  /** Whether the background color was assigned explicitly instead of coming from HPBACKGROUNDCOLOR. */
  private _backgroundColorSet: boolean
  /**
   * True while {@link syncBackgroundColorXData} is writing XData so
   * {@link onXDataChanged} does not re-enter and fight the setter.
   */
  private _syncingBackgroundColorXData = false
  /** Whether user-defined hatch pattern doubling is enabled. */
  private _patternDouble: boolean
  /** Whether pattern doubling was assigned explicitly instead of coming from HPDOUBLE. */
  private _patternDoubleSet: boolean
  /** The hatch style for determining which areas to hatch */
  private _hatchStyle: AcDbHatchStyle
  /** Whether the hatch style was assigned explicitly instead of coming from HPISLANDDETECTION. */
  private _hatchStyleSet: boolean
  /**
   * Hatch pattern origin in the hatch OCS (WCS XY when the normal is +Z).
   * Pattern definition-line bases are offset by this point when drawing/exporting.
   */
  private _originPoint: AcGePoint2d
  /** Whether {@link originPoint} was assigned explicitly instead of from HPORIGIN. */
  private _originPointSet: boolean
  /**
   * The current state of the gradient object.
   */
  private _hatchObjectType: AcDbHatchObjectType
  /** The angle, in radians, at which the current gradient definition is applied. */
  private _gradientAngle: number = 0
  /**
   * The current interpolation value between the gradient definition's default and shifted
   * values. The default is 0.0f.
   */
  private _gradientShift: number
  /**The one-color tint shade (luminance) value. */
  private _shadeTintValue: number
  /** Optional start color for gradient fill, stored as packed 0xRRGGBB. */
  private _gradientStartColor?: number
  /** Optional end color for gradient fill, stored as packed 0xRRGGBB. */
  private _gradientEndColor?: number
  /**
   * Pixel size used to determine the density for intersection and ray-casting
   * operations in hatch pattern computation for associative hatches and
   * hatches created with the Flood method (DXF group 47).
   */
  private _pixelSize?: number
  /** The type of the gradient pattern. */
  private _gradientType: AcDbGradientPatternType
  /** The name of the current gradient. */
  private _gradientName: string
  /**
   * Indicates whether the gradient hatch is transitioning from a start to a stop color (two-color)
   * or from a color to an adjusted luminance version of the same color (one-color). In the latter
   * case, the full luminance version is the "tint" and the zero luminance version is the "shade."
   */
  private _gradientOneColorMode: boolean

  /**
   * Creates a new hatch entity.
   *
   * This constructor initializes a hatch with default values.
   * The elevation is 0, pattern type is Predefined, pattern scale is 1,
   * pattern angle is 0, and hatch style is Normal.
   *
   * @example
   * ```typescript
   * const hatch = new AcDbHatch();
   * hatch.patternName = "ANSI31";
   * hatch.patternScale = 2.0;
   * ```
   */
  constructor() {
    super()
    this._elevation = 0
    this._geo = new AcGeArea2d()
    this._isSolidFill = false
    this._definitionLines = []
    this._definitionLinesAutoGenerated = false
    this._definitionLinesPatternName = ''
    this._definitionLinesPatternScale = 1
    this._patternName = ''
    this._patternNameSet = false
    this._patternType = AcDbHatchPatternType.Predefined
    this._patternAngle = 0
    this._patternAngleSet = false
    this._patternScale = 1
    this._patternScaleSet = false
    this._associative = false
    this._associativeSet = false
    this._pathSourceIds = []
    this._loopFlags = []
    this._backgroundColor = undefined
    this._backgroundColorSet = false
    this._patternDouble = false
    this._patternDoubleSet = false
    this._hatchStyle = AcDbHatchStyle.Normal
    this._hatchStyleSet = false
    this._originPoint = new AcGePoint2d(0, 0)
    this._originPointSet = false
    this._hatchObjectType = AcDbHatchObjectType.HatchObject
    this._gradientAngle = 0
    this._gradientShift = 0
    this._shadeTintValue = 0
    this._gradientStartColor = undefined
    this._gradientEndColor = undefined
    this._pixelSize = undefined
    this._gradientType = AcDbGradientPatternType.PreDefinedGradient
    this._gradientName = ''
    this._gradientOneColorMode = false
  }

  /**
   * Gets whether the hatch object is currently a gradient object.
   */
  get isGradient() {
    return this._hatchObjectType === AcDbHatchObjectType.GradientObject
  }

  /**
   * Gets whether the hatch object is currently using a hatched pattern.
   */
  get isHatch() {
    return this._hatchObjectType === AcDbHatchObjectType.HatchObject
  }

  /**
   * Gets whether the hatch object is configured for solid fill.
   */
  get isSolidFill() {
    return (
      this._isSolidFill ||
      acdbIsSolidHatchPatternName(this.getEffectivePatternName())
    )
  }
  /**
   * Sets whether the hatch object is configured for solid fill.
   */
  set isSolidFill(value: boolean) {
    this._isSolidFill = value
  }

  /**
   * Gets the effective hatch color.
   *
   * When the hatch does not have an explicit entity color, hatch color follows
   * HPCOLOR first and falls back to CECOLOR when HPCOLOR is unset.
   */
  override get color() {
    if (this.hasExplicitColor()) {
      return this.getEntityColor()
    }

    const db = this.database
    const hpColor = AcDbSysVarManager.instance().getVar(
      AcDbSystemVariables.HPCOLOR,
      db
    )
    if (
      hpColor instanceof AcCmColor &&
      hpColor.colorMethod !== AcCmColorMethod.None
    ) {
      return hpColor.clone()
    }

    return db.cecolor.clone()
  }

  /**
   * Sets an explicit hatch entity color.
   */
  override set color(value: AcCmColor) {
    this.setEntityColor(value)
  }

  /**
   * Gets the definition lines for the hatch pattern.
   *
   * @returns Array of hatch pattern lines
   *
   * @example
   * ```typescript
   * const definitionLines = hatch.definitionLines;
   * console.log(`Number of definition lines: ${definitionLines.length}`);
   * ```
   */
  get definitionLines() {
    return this._definitionLines
  }

  /**
   * The pattern name of this hatch.
   */
  get patternName() {
    return this._patternName
  }
  set patternName(value: string) {
    this._patternName = value ?? ''
    this._isSolidFill = acdbIsSolidHatchPatternName(this._patternName)
    this._patternNameSet = true
    this.updatePredefinedPatternDefinitionLines()
  }

  /**
   * The pattern name of this hatch.
   */
  get patternType() {
    return this._patternType
  }
  set patternType(value: AcDbHatchPatternType) {
    this._patternType = value
    if (
      value !== AcDbHatchPatternType.Predefined &&
      this._definitionLinesAutoGenerated
    ) {
      this._definitionLines = []
      this._definitionLinesAutoGenerated = false
      this._definitionLinesPatternName = ''
      this._definitionLinesPatternScale = 1
    }
    this.updatePredefinedPatternDefinitionLines()
  }

  /**
   * The pattern angle (in radians) of this hatch.
   */
  get patternAngle() {
    return this._patternAngle
  }
  set patternAngle(value: number) {
    this._patternAngle = value
    this._patternAngleSet = true
  }

  /**
   * The pattern scale of the hatch entity. It is a non-zero positive number.
   */
  get patternScale() {
    return this._patternScale
  }
  set patternScale(value: number) {
    this._patternScale = value
    this._patternScaleSet = true
    this.updatePredefinedPatternDefinitionLines()
  }

  /**
   * Whether this hatch is annotative (AcadAnnotative XDATA and/or scale contexts).
   */
  get annotative() {
    return acdbGetAnnotative(this)
  }
  set annotative(value: boolean) {
    acdbSetAnnotative(this, value)
  }

  /**
   * Indicates whether this hatch is associative with its defining boundary objects.
   */
  get associative() {
    return this._associative
  }
  set associative(value: boolean) {
    this._associative = !!value
    this._associativeSet = true
    this.notifyAssociationIndex()
  }

  /**
   * Soft-pointer source object ids for every boundary path (DXF 97/330).
   * Length matches {@link loops}.
   */
  get allPathSourceIds(): ReadonlyArray<ReadonlyArray<AcDbObjectId>> {
    return this._pathSourceIds
  }

  /**
   * Soft-pointer source object ids for the boundary path at `index`.
   */
  pathSourceIds(index: number): ReadonlyArray<AcDbObjectId> {
    return this._pathSourceIds[index] ?? []
  }

  /**
   * Replaces the source boundary soft-pointers for the path at `index`.
   */
  setPathSourceIds(index: number, ids: ReadonlyArray<AcDbObjectId>) {
    if (index < 0 || index >= this._geo.loops.length) return
    while (this._pathSourceIds.length < this._geo.loops.length) {
      this._pathSourceIds.push([])
    }
    this._pathSourceIds[index] = ids.filter(id => !!id).map(id => String(id))
    this.notifyAssociationIndex()
  }

  /**
   * True when any path still lists at least one source boundary id.
   */
  hasAnyPathSourceIds(): boolean {
    return this._pathSourceIds.some(ids => ids.length > 0)
  }

  /**
   * Removes `boundaryId` from every path's source list. When no sources remain,
   * clears the associative flag (geometry is kept).
   */
  removePathSourceId(boundaryId: AcDbObjectId) {
    const id = String(boundaryId)
    let changed = false
    for (let i = 0; i < this._pathSourceIds.length; i++) {
      const next = this._pathSourceIds[i].filter(sourceId => sourceId !== id)
      if (next.length !== this._pathSourceIds[i].length) {
        this._pathSourceIds[i] = next
        changed = true
      }
    }
    if (!changed) return
    if (!this.hasAnyPathSourceIds()) {
      this._associative = false
      this._associativeSet = true
    }
    this.notifyAssociationIndex()
  }

  /**
   * Optional background color of this hatch pattern.
   *
   * Persisted as XData under {@link HATCH_BACKGROUND_COLOR_APP} so DWG/DXF
   * round-trips match AutoCAD. `None` / `undefined` clears the background
   * (pattern gaps stay transparent).
   */
  get backgroundColor() {
    return this._backgroundColor
  }
  set backgroundColor(value: AcCmColor | undefined) {
    const next =
      value && value.colorMethod !== AcCmColorMethod.None
        ? value.clone()
        : undefined
    this._backgroundColor = next
    this._backgroundColorSet = true
    this.syncBackgroundColorXData()
  }

  /**
   * Indicates whether user-defined hatch pattern doubling is enabled.
   */
  get patternDouble() {
    return this._patternDouble
  }
  set patternDouble(value: boolean) {
    this._patternDouble = !!value
    this._patternDoubleSet = true
  }

  /**
   * Island style (DXF code 75). Applied when the hatch is drawn: `Normal`
   * fills by odd parity, `Outer` fills the outermost area only and `Ignore`
   * fills through unmarked islands. Loops flagged External, Textbox or
   * Outermost stay in the boundary and keep odd parity with each other.
   * Changing the style re-evaluates the fill.
   */
  get hatchStyle() {
    return this._hatchStyle
  }
  set hatchStyle(value: AcDbHatchStyle) {
    if (this._hatchStyle !== value) {
      this.invalidateAreasFromLoopsCache()
    }
    this._hatchStyle = value
    this._hatchStyleSet = true
  }

  /**
   * Hatch pattern origin point (OCS XY). Aligns pattern generation like AutoCAD
   * hatch origin / HPORIGIN.
   */
  get originPoint(): AcGePoint2d {
    return this._originPoint
  }
  set originPoint(value: { x: number; y: number }) {
    this._originPoint.set(value.x, value.y)
    this._originPointSet = true
  }

  /**
   * The elevation (Z-coordinate) of the hatch plane.
   */
  get elevation() {
    return this._elevation
  }
  set elevation(value: number) {
    this._elevation = value
  }

  /**
   * Extrusion direction / plane normal (DXF group 210).
   */
  get normal(): AcGeVector3d {
    return this._normal
  }
  set normal(value: AcGeVector3dLike) {
    this._normal.copy(value)
    if (this._normal.lengthSq() > 0) {
      this._normal.normalize()
    }
  }

  /**
   * Gets the current state of the gradient object.
   */
  get hatchObjectType(): AcDbHatchObjectType {
    return this._hatchObjectType
  }
  /**
   * Sets the current state of the gradient object.
   */
  set hatchObjectType(value: AcDbHatchObjectType) {
    this._hatchObjectType = value
  }

  /**
   * Gets the angle, in radians, at which the current gradient definition is applied.
   */
  get gradientAngle() {
    return this._gradientAngle
  }

  /**
   * Sets the angle, in radians, at which the current gradient definition is applied.
   */
  set gradientAngle(value: number) {
    this._gradientAngle = value
  }

  /**
   * Gets the current interpolation value between the gradient definition's default and shifted
   * values. The default is 0.0f.
   */
  get gradientShift() {
    return this._gradientShift
  }

  /**
   * Sets the current interpolation value between the gradient definition's default and shifted
   * values. The default is 0.0f.
   */
  set gradientShift(value: number) {
    this._gradientShift = value
  }

  /**
   * Gets the type of the gradient pattern.
   */
  get gradientType() {
    return this._gradientType
  }

  /**
   * Sets the type of the gradient pattern.
   */
  set gradientType(value: AcDbGradientPatternType) {
    this._gradientType = value
  }

  /**
   * Gets the name of the current gradient.
   */
  get gradientName() {
    if (this.isGradient && this._gradientName.trim() === '') {
      return DEFAULT_GRADIENT_HATCH_NAME
    }
    return this._gradientName
  }

  /**
   * Sets the name of the current gradient.
   */
  set gradientName(value: string) {
    this._gradientName = value ?? ''
  }

  /**
   * Gets whether the gradient hatch is transitioning from a start to a stop color (two-color).
   */
  get gradientOneColorMode() {
    return this._gradientOneColorMode
  }

  /**
   * Sets whether the gradient hatch is transitioning from a start to a stop color (two-color)
   * or from a color to an adjusted luminance version of the same color (one-color). In the latter
   * case, the full luminance version is the "tint" and the zero luminance version is the "shade."
   */
  set gradientOneColorMode(value: boolean) {
    this._gradientOneColorMode = value
  }

  /**
   * Gets the one-color tint shade (luminance) value.
   */
  get shadeTintValue() {
    return this._shadeTintValue
  }

  /**
   * Sets the one-color tint shade (luminance) value. If the gradient is using one-color mode,
   * this function sets the luminance value applied to the first color.
   */
  set shadeTintValue(value: number) {
    this._shadeTintValue = value
  }

  /**
   * Gets the optional first gradient color as a packed RGB value.
   */
  get gradientStartColor() {
    return this._gradientStartColor
  }

  /**
   * Sets the optional first gradient color as a packed RGB value.
   */
  set gradientStartColor(value: number | undefined) {
    this._gradientStartColor =
      value == null || !Number.isFinite(value) ? undefined : value & 0xffffff
  }

  /**
   * Gets the optional second gradient color as a packed RGB value.
   */
  get gradientEndColor() {
    return this._gradientEndColor
  }

  /**
   * Sets the optional second gradient color as a packed RGB value.
   */
  set gradientEndColor(value: number | undefined) {
    this._gradientEndColor =
      value == null || !Number.isFinite(value) ? undefined : value & 0xffffff
  }

  /**
   * Gets the pixel size used for intersection/ray-casting density
   * calculations (DXF group 47), for associative or Flood-method hatches.
   */
  get pixelSize() {
    return this._pixelSize
  }

  /**
   * Sets the pixel size used for intersection/ray-casting density
   * calculations (DXF group 47).
   */
  set pixelSize(value: number | undefined) {
    this._pixelSize = value
  }

  /**
   * Applies the current hatch-related system variables as persistent defaults
   * when this hatch is first added to a database.
   *
   * Imported hatches and programmatically assigned hatch values keep their own
   * explicit settings.
   *
   * @internal
   */
  applyPatternDefaultsFromSysVars(db: AcDbDatabase) {
    const manager = AcDbSysVarManager.instance()

    if (!this.hasExplicitLayer()) {
      const layer = manager.getVar(AcDbSystemVariables.HPLAYER, db)
      if (this.shouldUseSysVarOverride(layer)) {
        this.layer = layer as string
      }
    }

    if (!this.hasExplicitTransparency()) {
      const transparency = this.parseHpTransparency(
        manager.getVar(AcDbSystemVariables.HPTRANSPARENCY, db)
      )
      if (transparency) {
        this.transparency = transparency
      }
    }

    if (!this._backgroundColorSet) {
      // Display default only — do not invent HATCHBACKGROUNDCOLOR XData.
      // Per-entity XData is written when backgroundColor is set explicitly
      // (or when imported XData is applied via onXDataChanged).
      this._backgroundColor = this.parseHpBackgroundColor(
        manager.getVar(AcDbSystemVariables.HPBACKGROUNDCOLOR, db)
      )
      this._backgroundColorSet = true
    }

    if (!this._patternNameSet) {
      const patternName = manager.getVar(AcDbSystemVariables.HPNAME, db)
      this._patternName = typeof patternName === 'string' ? patternName : ''
      this._patternNameSet = true
    }

    if (!this._patternAngleSet) {
      const patternAngle = manager.getVar(AcDbSystemVariables.HPANG, db)
      this._patternAngle =
        typeof patternAngle === 'number' && Number.isFinite(patternAngle)
          ? patternAngle
          : 0
      this._patternAngleSet = true
    }

    if (!this._patternScaleSet) {
      this._patternScale = this.normalizePatternScale(
        manager.getVar(AcDbSystemVariables.HPSCALE, db)
      )
      this._patternScaleSet = true
    }

    if (!this._associativeSet) {
      const hpAssoc = manager.getVar(AcDbSystemVariables.HPASSOC, db)
      this._associative = typeof hpAssoc === 'number' ? hpAssoc !== 0 : false
      this._associativeSet = true
    }

    if (!this._hatchStyleSet) {
      this.invalidateAreasFromLoopsCache()
      this._hatchStyle = this.normalizeHatchStyle(
        manager.getVar(AcDbSystemVariables.HPISLANDDETECTION, db)
      )
      this._hatchStyleSet = true
    }

    if (!this._patternDoubleSet) {
      const hpDouble = manager.getVar(AcDbSystemVariables.HPDOUBLE, db)
      this._patternDouble =
        typeof hpDouble === 'number' ? hpDouble !== 0 : false
      this._patternDoubleSet = true
    }

    if (!this._originPointSet) {
      const mode = manager.getVar(AcDbSystemVariables.HPORIGINMODE, db)
      const modeNum = typeof mode === 'number' ? Math.trunc(mode) : 0
      // Modes 1–5 need hatch boundary extents and are applied by the HATCH
      // command after loops exist. Mode 0 uses the HPORIGIN session default.
      if (modeNum === 0) {
        const origin = manager.getVar(AcDbSystemVariables.HPORIGIN, db) as
          | { x?: number; y?: number }
          | undefined
        if (
          origin &&
          typeof origin.x === 'number' &&
          Number.isFinite(origin.x) &&
          typeof origin.y === 'number' &&
          Number.isFinite(origin.y)
        ) {
          this._originPoint.set(origin.x, origin.y)
        }
        this._originPointSet = true
      }
    }

    this.updatePredefinedPatternDefinitionLines()
  }

  private getEffectivePatternName() {
    if (this._patternNameSet) {
      return this._patternName
    }

    const db = this.database
    const value = AcDbSysVarManager.instance().getVar(
      AcDbSystemVariables.HPNAME,
      db
    )
    return typeof value === 'string' ? value : this._patternName
  }

  protected override shouldResolveColorFromCecolor() {
    return false
  }

  private getEffectivePatternAngle() {
    if (this._patternAngleSet) {
      return this._patternAngle
    }

    const db = this.database
    const value = AcDbSysVarManager.instance().getVar(
      AcDbSystemVariables.HPANG,
      db
    )
    return typeof value === 'number' && Number.isFinite(value)
      ? value
      : this._patternAngle
  }

  /**
   * Returns the pattern angle consumed by renderers.
   *
   * Explicit definition lines from DXF (or assigned directly) already include
   * pattern rotation in their angles and offsets. Only lines expanded from
   * bundled PAT entries need the entity-level pattern angle applied again.
   */
  private getRenderablePatternAngle() {
    if (
      !this._definitionLinesAutoGenerated &&
      this._definitionLines.length > 0
    ) {
      return 0
    }
    return this.getEffectivePatternAngle()
  }

  private getEffectivePatternScale() {
    if (this._patternScaleSet) {
      return this._patternScale
    }

    const db = this.database
    return this.normalizePatternScale(
      AcDbSysVarManager.instance().getVar(AcDbSystemVariables.HPSCALE, db)
    )
  }

  private getEffectiveAssociative() {
    if (this._associativeSet) {
      return this._associative
    }

    const db = this.database
    const value = AcDbSysVarManager.instance().getVar(
      AcDbSystemVariables.HPASSOC,
      db
    )
    return typeof value === 'number' ? value !== 0 : this._associative
  }

  private normalizePatternScale(value: unknown) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0
      ? value
      : 1
  }

  private normalizeHatchStyle(value: unknown) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return AcDbHatchStyle.Outer
    }

    if (value === AcDbHatchStyle.Normal) return AcDbHatchStyle.Normal
    if (value === AcDbHatchStyle.Ignore) return AcDbHatchStyle.Ignore
    return AcDbHatchStyle.Outer
  }

  private shouldUseSysVarOverride(value: unknown) {
    if (typeof value !== 'string') return false
    const normalized = value.trim().toLowerCase()
    return (
      normalized !== '' && normalized !== '.' && normalized !== 'use current'
    )
  }

  private parseHpBackgroundColor(value: unknown) {
    if (value instanceof AcCmColor) {
      return value.colorMethod === AcCmColorMethod.None
        ? undefined
        : value.clone()
    }

    if (typeof value !== 'string') return undefined
    const normalized = value.trim().toLowerCase()
    if (!normalized || normalized === '.' || normalized === 'none') {
      return undefined
    }

    return AcCmColor.fromString(value)
  }

  /**
   * Reads {@link HATCH_BACKGROUND_COLOR_APP} XData into {@link backgroundColor}.
   *
   * AutoCAD stores the per-hatch background as a packed CMC int32 (DXF 1071).
   */
  private applyBackgroundColorFromXData() {
    let raw: number | undefined
    for (const item of this.iterateXData(HATCH_BACKGROUND_COLOR_APP)) {
      if (
        item.code === AcDbDxfCode.ExtendedDataInteger32 &&
        typeof item.value === 'number' &&
        Number.isFinite(item.value)
      ) {
        raw = item.value
        break
      }
    }

    if (raw == null) {
      this._backgroundColor = undefined
      this._backgroundColorSet = true
      return
    }

    const color = acdbDecodeMLeaderStyleRawColor(raw)
    this._backgroundColor =
      color.colorMethod === AcCmColorMethod.None ? undefined : color
    this._backgroundColorSet = true
  }

  /**
   * Writes or clears {@link HATCH_BACKGROUND_COLOR_APP} XData to match
   * {@link backgroundColor}.
   */
  private syncBackgroundColorXData() {
    this._syncingBackgroundColorXData = true
    try {
      if (!this._backgroundColor) {
        this.removeXData(HATCH_BACKGROUND_COLOR_APP)
        return
      }

      const encoded = acdbEncodeMLeaderStyleRawColor(this._backgroundColor)
      this.setXData(
        new AcDbResultBuffer([
          {
            code: AcDbDxfCode.ExtendedDataRegAppName,
            value: HATCH_BACKGROUND_COLOR_APP
          },
          {
            code: AcDbDxfCode.ExtendedDataInteger32,
            value: encoded
          },
          // AutoCAD writes two empty ASCII strings after the CMC int32.
          { code: AcDbDxfCode.ExtendedDataAsciiString, value: '' },
          { code: AcDbDxfCode.ExtendedDataAsciiString, value: '' }
        ])
      )
    } finally {
      this._syncingBackgroundColorXData = false
    }
  }

  /**
   * Keeps {@link backgroundColor} in sync when hatch-background XData changes
   * (import, DXF read, or an explicit {@link setXData} / {@link removeXData}).
   */
  protected override onXDataChanged(appId: string): void {
    if (appId !== HATCH_BACKGROUND_COLOR_APP) return
    if (this._syncingBackgroundColorXData) return
    this.applyBackgroundColorFromXData()
  }

  private parseHpTransparency(value: unknown) {
    if (value instanceof AcCmTransparency) {
      return value.clone()
    }

    if (!this.shouldUseSysVarOverride(value)) {
      return undefined
    }

    const text = (value as string).trim()
    if (/^bylayer$/i.test(text) || /^byblock$/i.test(text)) {
      return AcCmTransparency.fromString(text)
    }

    const percentage = Number(text)
    if (Number.isInteger(percentage) && percentage >= 0 && percentage <= 90) {
      const transparency = new AcCmTransparency()
      transparency.percentage = percentage
      return transparency
    }

    return undefined
  }

  /**
   * Returns definition lines as DXF stores them: fully expanded, with the
   * pattern angle included. Lines expanded from the bundled PAT library do
   * not carry the entity pattern angle yet (renderers add it), so it is
   * applied here; explicit lines already include it.
   *
   * Hatch origin is applied as AutoCAD does: `origin + R(angle) * base`
   * (rotate pattern-relative bases, then translate by {@link originPoint}).
   */
  private getDxfDefinitionLines(patternAngle: number) {
    const ox = this._originPoint.x
    const oy = this._originPoint.y
    const withOrigin = (line: AcGiHatchPatternLine): AcGiHatchPatternLine => ({
      angle: line.angle,
      base: { x: line.base.x + ox, y: line.base.y + oy },
      offset: line.offset,
      dashLengths: line.dashLengths
    })
    if (!this._definitionLinesAutoGenerated || patternAngle === 0) {
      if (ox === 0 && oy === 0) {
        return this._definitionLines
      }
      return this._definitionLines.map(withOrigin)
    }
    const cos = Math.cos(patternAngle)
    const sin = Math.sin(patternAngle)
    const rotate = (p: { x: number; y: number }) => ({
      x: p.x * cos - p.y * sin,
      y: p.x * sin + p.y * cos
    })
    return this._definitionLines.map(line => {
      const rotated = {
        angle: line.angle + patternAngle,
        base: rotate(line.base),
        offset: rotate(line.offset),
        dashLengths: line.dashLengths
      }
      return withOrigin(rotated)
    })
  }

  /**
   * Definition lines + pattern angle for render / explode.
   *
   * Tessellators rotate each line base by `patternAngle`. AutoCAD places
   * bases as `origin + R(angle) * base`, so a non-zero {@link originPoint}
   * must be applied after that rotation. When both are non-zero, bake the
   * angle into the lines (same as DXF) and return `patternAngle: 0`.
   */
  private getRenderablePatternLines(): {
    definitionLines: AcGiHatchPatternLine[]
    patternAngle: number
  } {
    const patternAngle = this.getRenderablePatternAngle()
    const ox = this._originPoint.x
    const oy = this._originPoint.y
    if (ox === 0 && oy === 0) {
      return { definitionLines: this.definitionLines, patternAngle }
    }
    return {
      definitionLines: this.getDxfDefinitionLines(patternAngle),
      patternAngle: 0
    }
  }

  /**
   * Populates renderable pattern definition lines for predefined hatch names.
   *
   * `patternName`, `patternScale`, and `patternType` are the persistent hatch
   * metadata. Renderers consume `definitionLines`, so newly-created predefined
   * hatches need those lines expanded from the bundled PAT library. Imported
   * files usually already contain explicit definition lines; those are kept
   * intact unless they were previously auto-generated by this object.
   */
  private updatePredefinedPatternDefinitionLines(
    patternName = this.getEffectivePatternName(),
    patternScale = this.getEffectivePatternScale()
  ) {
    if (this.patternType !== AcDbHatchPatternType.Predefined) return

    const canReplace =
      this._definitionLinesAutoGenerated || this._definitionLines.length === 0
    if (!canReplace) return

    const normalizedPatternName = patternName.trim().toUpperCase()
    if (
      !normalizedPatternName ||
      acdbIsSolidHatchPatternName(normalizedPatternName)
    ) {
      this._definitionLines = []
      this._definitionLinesAutoGenerated = false
      this._definitionLinesPatternName = ''
      this._definitionLinesPatternScale = 1
      return
    }

    const scale = this.normalizePatternScale(patternScale)
    if (
      this._definitionLinesAutoGenerated &&
      this._definitionLinesPatternName === normalizedPatternName &&
      this._definitionLinesPatternScale === scale
    ) {
      return
    }

    const pattern = AcDbPredefinedAcadIsoPat.patterns.find(
      item => item.name.trim().toUpperCase() === normalizedPatternName
    )
    if (!pattern) {
      if (this._definitionLinesAutoGenerated) {
        this._definitionLines = []
        this._definitionLinesAutoGenerated = false
        this._definitionLinesPatternName = ''
        this._definitionLinesPatternScale = 1
      }
      return
    }

    this._definitionLines = pattern.lines.map(line => {
      const angle = (line.angle * Math.PI) / 180
      // PAT delta-x/delta-y are measured along and across the line, while
      // definition lines (DXF 45/46, and every renderer) hold the offset as a
      // world-space vector, so rotate it into the line direction.
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      return {
        angle,
        base: {
          x: line.originX * scale,
          y: line.originY * scale
        },
        offset: {
          x: (line.deltaX * cos - line.deltaY * sin) * scale,
          y: (line.deltaX * sin + line.deltaY * cos) * scale
        },
        dashLengths: line.dashes.map(dash => dash * scale)
      }
    })
    this._definitionLinesAutoGenerated = true
    this._definitionLinesPatternName = normalizedPatternName
    this._definitionLinesPatternScale = scale
  }

  /**
   * Boundary loops of this hatch (outer first, then holes).
   */
  get loops() {
    return this._geo.loops
  }

  /**
   * Append one loop to loops of this area. If it is the first loop added, it is the outer loop.
   * Otherwise, it is an inner loop.
   * @param loop Input the loop to append
   * @param boundaryPathTypeFlag DXF group 92 bits for this path. Omit for
   * loops created in memory (they are unmarked islands).
   */
  add(loop: AcGeLoop2dType, boundaryPathTypeFlag?: number) {
    this._geo.add(loop)
    this._pathSourceIds.push([])
    this._loopFlags.push(boundaryPathTypeFlag)
    this.invalidateAreasFromLoopsCache()
  }

  /**
   * Removes every boundary loop and its path source soft-pointers.
   */
  clearLoops() {
    this._geo.clear()
    this._pathSourceIds = []
    this._loopFlags = []
    this.invalidateAreasFromLoopsCache()
    this.notifyAssociationIndex()
  }

  /**
   * Replaces all boundary loops. Path source ids are cleared unless
   * `pathSourceIds` is provided with one entry per loop.
   */
  setLoops(
    loops: ReadonlyArray<AcGeLoop2dType>,
    pathSourceIds?: ReadonlyArray<ReadonlyArray<AcDbObjectId>>,
    boundaryPathTypeFlags?: ReadonlyArray<number | undefined>
  ) {
    this._geo.clear()
    this._pathSourceIds = []
    this._loopFlags = []
    loops.forEach((loop, index) => {
      this._geo.add(loop)
      const sources = pathSourceIds?.[index] ?? []
      this._pathSourceIds.push(sources.filter(id => !!id).map(id => String(id)))
      this._loopFlags.push(boundaryPathTypeFlags?.[index])
    })
    this.invalidateAreasFromLoopsCache()
    this.notifyAssociationIndex()
  }

  /**
   * Rebuilds boundary loops from live source boundary entities referenced by
   * {@link allPathSourceIds}. No-op when the hatch is non-associative or has
   * no source soft-pointers. Pattern / style properties are preserved.
   *
   * @returns `true` when loops were replaced.
   */
  rebuildLoopsFromSources(): boolean {
    if (!this.associative || !this.hasAnyPathSourceIds()) {
      return false
    }
    const database = this.database
    if (!database) return false

    const rebuiltLoops: AcGeLoop2dType[] = []
    const rebuiltSources: AcDbObjectId[][] = []
    const rebuiltFlags: Array<number | undefined> = []

    for (let i = 0; i < this._pathSourceIds.length; i++) {
      const sourceIds = this._pathSourceIds[i] ?? []
      if (sourceIds.length === 0) {
        // Keep prior geometry for paths that lost all sources.
        const existing = this._geo.loops[i]
        if (existing) {
          rebuiltLoops.push(existing.clone())
          rebuiltSources.push([])
          rebuiltFlags.push(this._loopFlags[i])
        }
        continue
      }

      const edges: AcGeBoundaryEdgeType[] = []
      const resolvedIds: AcDbObjectId[] = []
      for (const id of sourceIds) {
        const object = database.getObjectById(id)
        if (!(object instanceof AcDbEntity)) continue
        const entityEdges = acdbHatchBoundaryEdgesFromEntity(object)
        if (entityEdges.length === 0) continue
        edges.push(...entityEdges)
        resolvedIds.push(id)
      }

      if (edges.length === 0) {
        const existing = this._geo.loops[i]
        if (existing) {
          rebuiltLoops.push(existing.clone())
          rebuiltSources.push([])
          rebuiltFlags.push(this._loopFlags[i])
        }
        continue
      }

      const loop = this.buildLoopFromEdges(edges)
      if (!loop) {
        const existing = this._geo.loops[i]
        if (existing) {
          rebuiltLoops.push(existing.clone())
          rebuiltSources.push(resolvedIds)
          rebuiltFlags.push(this._loopFlags[i])
        }
        continue
      }
      rebuiltLoops.push(loop)
      rebuiltSources.push(resolvedIds)
      rebuiltFlags.push(this._loopFlags[i])
    }

    if (rebuiltLoops.length === 0) return false

    this._geo.clear()
    this._pathSourceIds = []
    this._loopFlags = []
    rebuiltLoops.forEach((loop, index) => {
      this._geo.add(loop)
      this._pathSourceIds.push(rebuiltSources[index] ?? [])
      this._loopFlags.push(rebuiltFlags[index])
    })
    if (!this.hasAnyPathSourceIds()) {
      this._associative = false
      this._associativeSet = true
    }
    this.invalidateAreasFromLoopsCache()
    this.notifyAssociationIndex()
    return true
  }

  /**
   * Translates path-source soft-pointers after a deep clone / wblock.
   */
  override translateClonedReferences(idMap: AcDbIdMapping): void {
    super.translateClonedReferences(idMap)
    this._pathSourceIds = this._pathSourceIds.map(sources =>
      sources.map(id => idMap.translateId(id) ?? '').filter(id => id.length > 0)
    )
    if (!this.hasAnyPathSourceIds() && this._associative) {
      this._associative = false
      this._associativeSet = true
    }
    this.notifyAssociationIndex()
  }

  private buildLoopFromEdges(
    edges: ReadonlyArray<AcGeBoundaryEdgeType>
  ): AcGeLoop2dType | undefined {
    const loops = AcGeLoop2d.assembleHatchBoundaryLoops(edges)
    if (loops.length === 1) return loops[0]
    // Multiple closed cycles from one source path: keep the largest by
    // edge count so associative rebuild still returns a single loop.
    if (loops.length > 1) {
      return loops.reduce((best, loop) =>
        loop.numberOfEdges > best.numberOfEdges ? loop : best
      )
    }
    return undefined
  }

  private notifyAssociationIndex() {
    // Only notify when this hatch is bound to a database. Accessing
    // {@link database} before bind falls back to the working database and
    // can throw when none is set (e.g. constructing an unbound hatch).
    const database = (this as unknown as { _database?: AcDbDatabase })._database
    database?.hatchAssociationIndex?.refresh(this)
  }

  private invalidateAreasFromLoopsCache() {
    this._areasFromLoopsCache = null
  }

  /**
   * True when a stored boundary loop can produce hatch fill.
   *
   * Open polylines and edge paths that do not form a closed cycle (including
   * associative debris concatenated into one path) must not be filled —
   * AutoCAD drops them, and concatenating scraps invents huge bogus regions.
   */
  private isFillableBoundaryLoop(loop: AcGeLoop2dType): boolean {
    if (loop instanceof AcGePolyline2d) {
      return loop.closed
    }
    if (loop instanceof AcGeLoop2d) {
      return (
        loop.numberOfEdges > 0 &&
        AcGeLoop2d.edgesFormClosedCycle(loop.curves, 1.0)
      )
    }
    return true
  }

  /**
   * True when DXF group 92 marks the loop as a boundary contour.
   *
   * External (1), Textbox (8) and Outermost (16) are stored contours.
   * Polyline (2) and Derived (4) do not, by themselves, stop Ignore style
   * from treating the loop as an island.
   */
  private isExplicitBoundaryFlag(flag: number | undefined): boolean {
    return typeof flag === 'number' && (flag & 0x19) !== 0
  }

  /**
   * Group 92 written for one loop. Stored flags round-trip; in-memory loops
   * keep the previous default (polyline bit, or External on the first
   * edge path).
   */
  private boundaryPathTypeFlagForExport(
    index: number,
    loop: AcGeLoop2dType
  ): number {
    const stored = this._loopFlags[index]
    if (loop instanceof AcGePolyline2d) {
      return (stored ?? 0) | 2
    }
    if (stored != null) return stored
    return index === 0 ? 1 : 0
  }

  private buildAreasFromLoops() {
    if (this._areasFromLoopsCache != null) {
      return this._areasFromLoopsCache
    }

    const indexed = this._geo.loops
      .map((loop, index) => ({
        loop,
        flag: this._loopFlags[index]
      }))
      .filter(entry => this.isFillableBoundaryLoop(entry.loop))
    const loops = indexed.map(entry => entry.loop)
    if (loops.length === 0) {
      this._areasFromLoopsCache = []
      return this._areasFromLoopsCache
    }
    if (loops.length === 1) {
      if (loops[0] === this._geo.loops[0] && this._geo.loops.length === 1) {
        this._areasFromLoopsCache = [this._geo]
      } else {
        const single = new AcGeArea2d()
        single.add(loops[0])
        this._areasFromLoopsCache = [single]
      }
      return this._areasFromLoopsCache
    }

    const fillable = new AcGeArea2d()
    loops.forEach(loop => fillable.add(loop))
    const hierarchy = fillable.buildHierarchy()
    const areas: AcGeArea2d[] = []
    // AutoCAD keeps every detected loop and applies the island style when
    // drawing (DXF code 75). Normal: odd parity. Outer: outermost area only
    // (the first island tier are holes, deeper loops are skipped). Ignore:
    // unmarked islands are filled through. A loop whose group-92 flag has
    // External, Textbox or Outermost set is a stored contour, not an island.
    // Those contours keep odd parity with each other, so a counter stays open
    // and a contour nested inside that counter is filled again. Dropping them
    // paints solid glyph hatches shut.
    const style = this._hatchStyle
    const keepAsBoundary = (index: number) =>
      style !== AcDbHatchStyle.Ignore ||
      this.isExplicitBoundaryFlag(indexed[index]?.flag)

    const visit = (node: AcGeIndexNode, depth: number) => {
      if (node.index >= 0 && depth % 2 === 0) {
        const area = new AcGeArea2d()
        area.add(loops[node.index])
        node.children.forEach(child => {
          if (child.index < 0 || !keepAsBoundary(child.index)) return
          area.add(loops[child.index])
        })
        areas.push(area)
      }
      if (style === AcDbHatchStyle.Normal || style === AcDbHatchStyle.Ignore) {
        node.children.forEach(child => {
          if (child.index < 0 || !keepAsBoundary(child.index)) return
          visit(child, depth + 1)
        })
      }
    }

    hierarchy.children.forEach(child => visit(child, 0))

    this._areasFromLoopsCache = areas.length > 0 ? areas : [fillable]
    return this._areasFromLoopsCache
  }

  private getCalculatedAreaValue(): number {
    const areas = this.buildAreasFromLoops()
    if (areas.length === 0) return 0
    return areas.reduce((sum, area) => sum + area.area, 0)
  }

  /**
   * The area enclosed by this hatch, including holes.
   */
  get area(): number {
    return this.getCalculatedAreaValue()
  }

  /**
   * @inheritdoc
   */
  get geometricExtents() {
    const areas = this.buildAreasFromLoops()
    if (areas.length === 0) {
      return new AcGeBox3d()
    }
    const extents = new AcGeBox3d()
    areas.forEach(area => {
      const box = area.box
      extents.union(
        new AcGeBox3d().setFromPoints([
          acgeTransformOcsPointToWcs(
            { x: box.min.x, y: box.min.y, z: this._elevation },
            this._normal
          ),
          acgeTransformOcsPointToWcs(
            { x: box.max.x, y: box.min.y, z: this._elevation },
            this._normal
          ),
          acgeTransformOcsPointToWcs(
            { x: box.max.x, y: box.max.y, z: this._elevation },
            this._normal
          ),
          acgeTransformOcsPointToWcs(
            { x: box.min.x, y: box.max.y, z: this._elevation },
            this._normal
          )
        ])
      )
    })
    return extents
  }

  /** @inheritdoc */
  override subGetIntersectCurves(): AcGeIntersectPrimitive[] {
    return acdbIntersectPrimitivesFromAreaLoops(
      this._geo.loops,
      this._elevation,
      this._normal
    )
  }

  /**
   * Returns the full property definition for this hatch entity, including
   * general group, pattern group, and geometry group.
   *
   * The geometry group exposes editable start/end coordinates via
   * {@link AcDbPropertyAccessor} so the property palette can update
   * the hatch in real-time.
   *
   * Each property is an {@link AcDbEntityRuntimeProperty}.
   */
  get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [
        this.getGeneralProperties(),
        {
          groupName: 'pattern',
          properties: [
            {
              name: 'patternType',
              type: 'enum',
              editable: true,
              options: [
                { label: AcDbHatchPatternType[0], value: 0 },
                { label: AcDbHatchPatternType[1], value: 1 },
                { label: AcDbHatchPatternType[2], value: 2 }
              ],
              accessor: {
                get: () => this.patternType,
                set: (v: AcDbHatchPatternType) => {
                  this.patternType = v
                }
              }
            },
            {
              name: 'patternName',
              type: 'string',
              editable: true,
              accessor: {
                get: () => this.patternName,
                set: (v: string) => {
                  this.patternName = v
                }
              }
            },
            {
              name: 'patternAngle',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.patternAngle,
                set: (v: number) => {
                  this.patternAngle = v
                }
              }
            },
            {
              name: 'patternScale',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.patternScale,
                set: (v: number) => {
                  if (Number.isFinite(v) && v > 0) this.patternScale = v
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
              name: 'associative',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.associative,
                set: (v: boolean) => {
                  this.associative = v
                }
              }
            },
            {
              name: 'backgroundColor',
              type: 'color',
              editable: true,
              accessor: {
                get: () => this.backgroundColor,
                set: (v: AcCmColor | undefined) => {
                  this.backgroundColor = v
                }
              }
            },
            {
              name: 'patternDouble',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.patternDouble,
                set: (v: boolean) => {
                  this.patternDouble = v
                }
              }
            },
            {
              name: 'isGradient',
              type: 'boolean',
              editable: false,
              accessor: {
                get: () => this.isGradient
              }
            },
            // Solid fill follows the pattern name (SOLID); choose the pattern
            // instead of toggling the flag.
            acdbCreateProperty(
              'isSolidFill',
              'boolean',
              () => this.isSolidFill
            ),
            {
              name: 'hatchStyle',
              type: 'enum',
              editable: true,
              options: [
                { label: AcDbHatchStyle[0], value: 0 },
                { label: AcDbHatchStyle[1], value: 1 },
                { label: AcDbHatchStyle[2], value: 2 }
              ],
              accessor: {
                get: () => this.hatchStyle,
                set: (v: AcDbHatchStyle) => {
                  this.hatchStyle = v
                }
              }
            },
            {
              name: 'gradientAngle',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.gradientAngle,
                set: (v: number) => {
                  this.gradientAngle = v
                }
              }
            },
            {
              name: 'gradientName',
              type: 'string',
              editable: true,
              accessor: {
                get: () => this.gradientName,
                set: (v: string) => {
                  this.gradientName = v
                }
              }
            },
            {
              name: 'gradientType',
              type: 'enum',
              editable: true,
              options: [
                {
                  label: AcDbGradientPatternType[0],
                  value: 0
                },
                {
                  label: AcDbGradientPatternType[1],
                  value: 1
                }
              ],
              accessor: {
                get: () => this.gradientType,
                set: (v: AcDbGradientPatternType) => {
                  this.gradientType = v
                }
              }
            },
            {
              name: 'gradientShift',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.gradientShift,
                set: (v: number) => {
                  this.gradientShift = v
                }
              }
            },
            {
              name: 'gradientOneColorMode',
              type: 'boolean',
              editable: true,
              accessor: {
                get: () => this.gradientOneColorMode,
                set: (v: boolean) => {
                  this.gradientOneColorMode = v
                }
              }
            },
            {
              name: 'shadeTintValue',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.shadeTintValue,
                set: (v: number) => {
                  this.shadeTintValue = v
                }
              }
            },
            // Gradient colors are stored as packed RGB; the palette edits
            // them as true colors.
            acdbCreateProperty<AcCmColor | undefined>(
              'gradientStartColor',
              'color',
              () => {
                const rgb = this.gradientStartColor
                return rgb == null
                  ? undefined
                  : new AcCmColor().setRGBValue(rgb)
              },
              (value: AcCmColor | undefined) => {
                this.gradientStartColor = value?.RGB
              }
            ),
            // Gradient colors are stored as packed RGB; the palette edits
            // them as true colors.
            acdbCreateProperty<AcCmColor | undefined>(
              'gradientEndColor',
              'color',
              () => {
                const rgb = this.gradientEndColor
                return rgb == null
                  ? undefined
                  : new AcCmColor().setRGBValue(rgb)
              },
              (value: AcCmColor | undefined) => {
                this.gradientEndColor = value?.RGB
              }
            ),
            {
              name: 'hatchObjectType',
              type: 'enum',
              editable: true,
              options: [
                {
                  label: AcDbHatchObjectType[AcDbHatchObjectType.HatchObject],
                  value: AcDbHatchObjectType.HatchObject
                },
                {
                  label:
                    AcDbHatchObjectType[AcDbHatchObjectType.GradientObject],
                  value: AcDbHatchObjectType.GradientObject
                }
              ],
              accessor: {
                get: () => this.hatchObjectType,
                set: (v: AcDbHatchObjectType) => {
                  this.hatchObjectType = v
                }
              }
            }
          ]
        },
        {
          groupName: 'geometry',
          properties: [
            {
              name: 'elevation',
              type: 'float',
              editable: true,
              accessor: {
                get: () => this.elevation,
                set: (v: number) => {
                  this.elevation = v
                }
              }
            },
            {
              name: 'area',
              type: 'float',
              editable: false,
              accessor: {
                get: () => this.area
              }
            },
            ...acdbVector3dProperties('normal', () => this.normal)
          ]
        }
      ]
    }
  }

  /**
   * Gets the grip points for this hatch.
   *
   * Associative hatches do not expose editable grips in AutoCAD. Non-associative
   * hatches return boundary definition points from all loops.
   *
   * @returns Array of grip points as 3D points
   */
  subGetGripPoints() {
    if (this.associative) {
      return []
    }
    return this.collectBoundaryGripPoints()
  }

  /** @inheritdoc */
  subMoveGripPointsAt(indices: number[], offset: AcGeVector3dLike) {
    if (this.associative) {
      return this
    }
    // Grips are exposed in WCS; boundary loops are stored in OCS.
    const ocsOffset = acgeTransformWcsVectorToOcs(offset, this._normal)
    acdbForEachGripIndex(indices, index => {
      this.moveBoundaryGripPointAt(index, ocsOffset)
    })
    this.invalidateAreasFromLoopsCache()
    return this
  }

  /**
   * Local stretch: move selected stretch points via grip editing.
   */
  override subMoveStretchPointsAt(indices: number[], offset: AcGeVector3dLike) {
    return acdbMoveStretchPointsViaGrips(this, indices, offset)
  }

  /**
   * Maps an OCS boundary point (plus elevation) into WCS using {@link normal}.
   */
  private ocsPointToWcs(x: number, y: number): AcGePoint3d {
    return acgeTransformOcsPointToWcs(
      { x, y, z: this._elevation },
      this._normal
    )
  }

  /**
   * Collects editable grip points from hatch boundary loops.
   */
  private collectBoundaryGripPoints() {
    const gripPoints = new Array<AcGePoint3d>()
    const elevation = this._elevation
    const seen = new Set<string>()

    const appendPoint = (point: AcGePoint3dLike) => {
      const key = `${point.x},${point.y},${point.z ?? 0}`
      if (seen.has(key)) return
      seen.add(key)
      gripPoints.push(this.ocsPointToWcs(point.x, point.y))
    }

    this._geo.loops.forEach(loop => {
      if (loop instanceof AcGePolyline2d) {
        const vertexCount = loop.numberOfVertices
        for (let index = 0; index < vertexCount; index++) {
          const vertex = loop.getPointAt(index)
          appendPoint({ x: vertex.x, y: vertex.y, z: elevation })
        }
        return
      }

      loop.curves.forEach(curve => {
        if (curve instanceof AcGeLine2d) {
          appendPoint({
            x: curve.startPoint.x,
            y: curve.startPoint.y,
            z: elevation
          })
          appendPoint({
            x: curve.endPoint.x,
            y: curve.endPoint.y,
            z: elevation
          })
        } else if (curve instanceof AcGeCircArc2d) {
          appendPoint({
            x: curve.startPoint.x,
            y: curve.startPoint.y,
            z: elevation
          })
          appendPoint({
            x: curve.endPoint.x,
            y: curve.endPoint.y,
            z: elevation
          })
          appendPoint({
            x: curve.midPoint.x,
            y: curve.midPoint.y,
            z: elevation
          })
        } else if (curve instanceof AcGeEllipseArc2d) {
          appendPoint({
            x: curve.startPoint.x,
            y: curve.startPoint.y,
            z: elevation
          })
          appendPoint({
            x: curve.endPoint.x,
            y: curve.endPoint.y,
            z: elevation
          })
          const mid = curve.getPoint(0.5)
          appendPoint({ x: mid.x, y: mid.y, z: elevation })
        }
      })
    })

    return gripPoints
  }

  /**
   * Moves one boundary grip point using the same index order as
   * {@link collectBoundaryGripPoints}.
   */
  private moveBoundaryGripPointAt(gripIndex: number, offset: AcGeVector3dLike) {
    let currentIndex = 0
    const elevation = this._elevation
    const seen = new Set<string>()

    const tryMove = (point: AcGePoint3dLike, move: () => void) => {
      const key = `${point.x},${point.y},${point.z ?? 0}`
      if (seen.has(key)) return
      seen.add(key)
      if (currentIndex === gripIndex) {
        move()
      }
      currentIndex++
    }

    this._geo.loops.forEach(loop => {
      if (loop instanceof AcGePolyline2d) {
        const vertexCount = loop.numberOfVertices
        for (let index = 0; index < vertexCount; index++) {
          const vertex = loop.vertices[index]
          if (!vertex) continue
          tryMove({ x: vertex.x, y: vertex.y, z: elevation }, () => {
            acdbMovePolyline2dVertexAt(loop.vertices, index, offset)
          })
        }
        return
      }

      loop.curves.forEach(curve => {
        if (curve instanceof AcGeLine2d) {
          tryMove(
            { x: curve.startPoint.x, y: curve.startPoint.y, z: elevation },
            () => {
              curve.startPoint.x += offset.x
              curve.startPoint.y += offset.y
            }
          )
          tryMove(
            { x: curve.endPoint.x, y: curve.endPoint.y, z: elevation },
            () => {
              curve.endPoint.x += offset.x
              curve.endPoint.y += offset.y
            }
          )
        } else if (curve instanceof AcGeCircArc2d) {
          tryMove(
            { x: curve.startPoint.x, y: curve.startPoint.y, z: elevation },
            () => this.moveCircArc2dGripPoint(curve, 'start', offset)
          )
          tryMove(
            { x: curve.endPoint.x, y: curve.endPoint.y, z: elevation },
            () => this.moveCircArc2dGripPoint(curve, 'end', offset)
          )
          tryMove(
            { x: curve.midPoint.x, y: curve.midPoint.y, z: elevation },
            () => this.moveCircArc2dGripPoint(curve, 'mid', offset)
          )
        } else if (curve instanceof AcGeEllipseArc2d) {
          tryMove(
            { x: curve.startPoint.x, y: curve.startPoint.y, z: elevation },
            () => this.moveEllipseArc2dGripPoint(curve, 'start', offset)
          )
          tryMove(
            { x: curve.endPoint.x, y: curve.endPoint.y, z: elevation },
            () => this.moveEllipseArc2dGripPoint(curve, 'end', offset)
          )
          const mid = curve.getPoint(0.5)
          tryMove({ x: mid.x, y: mid.y, z: elevation }, () =>
            this.moveEllipseArc2dGripPoint(curve, 'mid', offset)
          )
        }
      })
    })
  }

  private moveCircArc2dGripPoint(
    arc: AcGeCircArc2d,
    which: 'start' | 'end' | 'mid',
    offset: AcGeVector3dLike
  ) {
    const center = arc.center
    switch (which) {
      case 'start': {
        const point = arc.startPoint
        arc.startAngle = Math.atan2(
          point.y + offset.y - center.y,
          point.x + offset.x - center.x
        )
        break
      }
      case 'end': {
        const point = arc.endPoint
        arc.endAngle = Math.atan2(
          point.y + offset.y - center.y,
          point.x + offset.x - center.x
        )
        break
      }
      case 'mid': {
        const mid = arc.midPoint
        const movedArc = new AcGeCircArc2d(
          arc.startPoint,
          { x: mid.x + offset.x, y: mid.y + offset.y },
          arc.endPoint
        )
        arc.center = movedArc.center
        arc.radius = movedArc.radius
        arc.startAngle = movedArc.startAngle
        arc.endAngle = movedArc.endAngle
        arc.clockwise = movedArc.clockwise
        break
      }
    }
  }

  private moveEllipseArc2dGripPoint(
    arc: AcGeEllipseArc2d,
    which: 'start' | 'end' | 'mid',
    offset: AcGeVector3dLike
  ) {
    const center = arc.center
    switch (which) {
      case 'start': {
        const point = arc.startPoint
        arc.startAngle = Math.atan2(
          point.y + offset.y - center.y,
          point.x + offset.x - center.x
        )
        break
      }
      case 'end': {
        const point = arc.endPoint
        arc.endAngle = Math.atan2(
          point.y + offset.y - center.y,
          point.x + offset.x - center.x
        )
        break
      }
      case 'mid': {
        const mid = arc.getPoint(0.5)
        const dx = mid.x + offset.x - arc.center.x
        const dy = mid.y + offset.y - arc.center.y
        const currentRadius = Math.hypot(
          mid.x - arc.center.x,
          mid.y - arc.center.y
        )
        const targetRadius = Math.hypot(dx, dy)
        if (currentRadius > 0 && targetRadius > 0) {
          const scale = targetRadius / currentRadius
          arc.majorAxisRadius *= scale
          arc.minorAxisRadius *= scale
        }
        break
      }
    }
  }

  /**
   * Gets the object snap points for hatch boundary geometry.
   */
  subGetOsnapPoints(
    osnapMode: AcDbOsnapMode,
    wcsPickPoint: AcGePoint3dLike,
    _lastPoint: AcGePoint3dLike,
    wcsSnapPoints: AcGePoint3dLike[]
  ) {
    const elevation = this._elevation
    // Snaps are exposed in WCS; boundary loops are stored in OCS.
    const pickPoint = acgeTransformWcsPointToOcs(wcsPickPoint, this._normal)
    const snapPoints: AcGePoint3d[] = []
    const nearestCandidates: AcGePoint3d[] = []

    this._geo.loops.forEach(loop => {
      if (loop instanceof AcGePolyline2d) {
        const geo = loop
        const vertexCount = geo.numberOfVertices
        if (vertexCount === 0) return

        switch (osnapMode) {
          case AcDbOsnapMode.EndPoint:
            for (let index = 0; index < vertexCount; index++) {
              const vertex = geo.getPointAt(index)
              snapPoints.push(new AcGePoint3d(vertex.x, vertex.y, elevation))
            }
            break
          case AcDbOsnapMode.MidPoint:
          case AcDbOsnapMode.Nearest:
          case AcDbOsnapMode.Perpendicular:
          case AcDbOsnapMode.Tangent: {
            const segmentCount = loop.closed ? vertexCount : vertexCount - 1
            for (let index = 0; index < segmentCount; index++) {
              const segmentSnaps: AcGePoint3d[] = []
              acdbCollectPolyline2dSegmentOsnapPoints(
                geo.getPointAt(index),
                geo.getPointAt((index + 1) % vertexCount),
                geo.vertices[index]?.bulge,
                elevation,
                osnapMode,
                pickPoint,
                segmentSnaps
              )
              if (osnapMode === AcDbOsnapMode.MidPoint) {
                snapPoints.push(...segmentSnaps)
              } else {
                nearestCandidates.push(...segmentSnaps)
              }
            }
            break
          }
          default:
            break
        }
        return
      }

      loop.curves.forEach(curve => {
        if (curve instanceof AcGeLine2d) {
          const segmentSnaps: AcGePoint3d[] = []
          acdbCollectPolyline2dSegmentOsnapPoints(
            curve.startPoint,
            curve.endPoint,
            undefined,
            elevation,
            osnapMode,
            pickPoint,
            segmentSnaps
          )
          if (osnapMode === AcDbOsnapMode.MidPoint) {
            snapPoints.push(...segmentSnaps)
          } else if (
            osnapMode === AcDbOsnapMode.Nearest ||
            osnapMode === AcDbOsnapMode.Perpendicular ||
            osnapMode === AcDbOsnapMode.Tangent
          ) {
            nearestCandidates.push(...segmentSnaps)
          } else {
            snapPoints.push(...segmentSnaps)
          }
        } else if (curve instanceof AcGeCircArc2d) {
          switch (osnapMode) {
            case AcDbOsnapMode.EndPoint:
              snapPoints.push(
                new AcGePoint3d(
                  curve.startPoint.x,
                  curve.startPoint.y,
                  elevation
                ),
                new AcGePoint3d(curve.endPoint.x, curve.endPoint.y, elevation)
              )
              break
            case AcDbOsnapMode.MidPoint:
              snapPoints.push(
                new AcGePoint3d(curve.midPoint.x, curve.midPoint.y, elevation)
              )
              break
            case AcDbOsnapMode.Nearest: {
              const nearest = curve.nearestPoint({
                x: pickPoint.x,
                y: pickPoint.y
              })
              nearestCandidates.push(
                new AcGePoint3d(nearest.x, nearest.y, elevation)
              )
              break
            }
            case AcDbOsnapMode.Perpendicular: {
              const perpPoints = curve.perpendicularPoints({
                x: pickPoint.x,
                y: pickPoint.y
              })
              perpPoints.forEach(point =>
                nearestCandidates.push(
                  new AcGePoint3d(point.x, point.y, elevation)
                )
              )
              break
            }
            case AcDbOsnapMode.Tangent: {
              const tangentPoints = curve.tangentPoints({
                x: pickPoint.x,
                y: pickPoint.y
              })
              tangentPoints.forEach(point =>
                nearestCandidates.push(
                  new AcGePoint3d(point.x, point.y, elevation)
                )
              )
              break
            }
            default:
              break
          }
        } else if (curve instanceof AcGeEllipseArc2d) {
          switch (osnapMode) {
            case AcDbOsnapMode.EndPoint:
              snapPoints.push(
                new AcGePoint3d(
                  curve.startPoint.x,
                  curve.startPoint.y,
                  elevation
                ),
                new AcGePoint3d(curve.endPoint.x, curve.endPoint.y, elevation)
              )
              break
            case AcDbOsnapMode.MidPoint: {
              const mid = curve.getPoint(0.5)
              snapPoints.push(new AcGePoint3d(mid.x, mid.y, elevation))
              break
            }
            case AcDbOsnapMode.Nearest: {
              const nearest = curve.nearestPoint({
                x: pickPoint.x,
                y: pickPoint.y
              })
              nearestCandidates.push(
                new AcGePoint3d(nearest.x, nearest.y, elevation)
              )
              break
            }
            case AcDbOsnapMode.Perpendicular: {
              const perpPoints = curve.perpendicularPoints({
                x: pickPoint.x,
                y: pickPoint.y
              })
              perpPoints.forEach(point =>
                nearestCandidates.push(
                  new AcGePoint3d(point.x, point.y, elevation)
                )
              )
              break
            }
            case AcDbOsnapMode.Tangent: {
              const tangentPoints = curve.tangentPoints({
                x: pickPoint.x,
                y: pickPoint.y
              })
              tangentPoints.forEach(point =>
                nearestCandidates.push(
                  new AcGePoint3d(point.x, point.y, elevation)
                )
              )
              break
            }
            default:
              break
          }
        }
      })
    })

    if (
      (osnapMode === AcDbOsnapMode.Nearest ||
        osnapMode === AcDbOsnapMode.Perpendicular ||
        osnapMode === AcDbOsnapMode.Tangent) &&
      nearestCandidates.length > 0
    ) {
      const nearest = acdbPickNearestOsnapPoint(pickPoint, nearestCandidates)
      snapPoints.length = 0
      if (nearest) snapPoints.push(nearest)
    }
    snapPoints.forEach(point =>
      wcsSnapPoints.push(this.ocsPointToWcs(point.x, point.y))
    )
  }

  /**
   * Solid (non-gradient) hatches that draw as a single `area` call.
   * Multi-loop hatches that become a `group` of areas stay on the legacy path.
   *
   * @internal
   */
  override get directBatchPrimitive() {
    if (!this.isSolidFill || this.isGradient) {
      return null
    }
    const areas = this.buildAreasFromLoops()
    if (areas.length > 1) {
      return null
    }
    // Non-fillable loops only: do not batch-draw raw `_geo` scraps.
    if (areas.length === 0 && this._geo.loops.length > 0) {
      return null
    }
    return 'area' as const
  }

  /**
   * Resolves pattern scale / draw-info for the active CANNOSCALE when this
   * hatch is annotative.
   */
  resolveAnnotativePresentation(): {
    patternScale: number
    preferred?: AcDbAnnotationScaleContext
    annotationScale?: AcDbAnnotationScaleDrawInfo
  } {
    const baseScale = this.getEffectivePatternScale()
    const contexts = acdbGetAnnotationScaleContexts(this)
    const isAnnotative = contexts.length > 0 || acdbIsAnnotativeObject(this)

    let patternScale = baseScale
    let preferred: AcDbAnnotationScaleContext | undefined
    let annotationScale: AcDbAnnotationScaleDrawInfo | undefined

    if (isAnnotative && contexts.length > 0) {
      preferred =
        acdbMatchAnnotationScaleContext(contexts, this.database?.cannoscale) ??
        contexts.find(c => c.isDefault) ??
        contexts[0]
      annotationScale = acdbBuildAnnotationScaleDrawInfo(contexts, preferred)
      const ctx = preferred.contextData
      if (ctx instanceof AcDbHatchScaleContextData && ctx.patternScale > 0) {
        patternScale = ctx.patternScale
      } else {
        patternScale = acdbAnnotativeModelHeight(
          acdbAnnotativePaperHeight(baseScale, contexts),
          preferred.scale.scaleFactor
        )
      }
    } else if (isAnnotative) {
      annotationScale = acdbResolveAnnotationScaleDrawInfo(this).annotationScale
    }

    return { patternScale, preferred, annotationScale }
  }

  private getOcsToWcsProjectionMatrix() {
    // Exact (0,0,1) is common, but DWG normals often carry ~1e-18 noise. Treat
    // near-+Z as already in WCS so we skip a no-op transform that can still
    // trip degenerate boundary arcs (start≈end full circles).
    if (
      AcGeTol.equalToZero(this._normal.x) &&
      AcGeTol.equalToZero(this._normal.y) &&
      AcGeTol.equal(this._normal.z, 1)
    ) {
      return undefined
    }
    if (this._normal.lengthSq() === 0) {
      return undefined
    }

    const origin = acgeTransformOcsPointToWcs(
      { x: 0, y: 0, z: this._elevation },
      this._normal
    )
    const xAxis = acgeTransformOcsPointToWcs(
      { x: 1, y: 0, z: this._elevation },
      this._normal
    )
    const yAxis = acgeTransformOcsPointToWcs(
      { x: 0, y: 1, z: this._elevation },
      this._normal
    )

    return new AcGeMatrix2d(
      xAxis.x - origin.x,
      yAxis.x - origin.x,
      origin.x,
      xAxis.y - origin.y,
      yAxis.y - origin.y,
      origin.y,
      0,
      0,
      1
    )
  }

  private transformDefinitionLinesToWcs(
    matrix: AcGeMatrix2d,
    definitionLines: AcGiHatchPatternLine[],
    patternAngle: number
  ): AcGiHatchPatternLine[] {
    const elements = matrix.elements
    const transformPoint = (x: number, y: number) => ({
      x: elements[0] * x + elements[3] * y + elements[6],
      y: elements[1] * x + elements[4] * y + elements[7]
    })
    const transformVector = (x: number, y: number) => ({
      x: elements[0] * x + elements[3] * y,
      y: elements[1] * x + elements[4] * y
    })
    const rotate = (x: number, y: number, angle: number) => {
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      return { x: x * cos - y * sin, y: x * sin + y * cos }
    }

    return definitionLines.map(line => {
      const base = rotate(line.base.x, line.base.y, patternAngle)
      const offset = rotate(line.offset.x, line.offset.y, patternAngle)
      const direction = transformVector(
        Math.cos(line.angle + patternAngle),
        Math.sin(line.angle + patternAngle)
      )

      return {
        angle: Math.atan2(direction.y, direction.x),
        base: transformPoint(base.x, base.y),
        offset: transformVector(offset.x, offset.y),
        dashLengths: line.dashLengths.map(
          length => length * Math.hypot(direction.x, direction.y)
        )
      }
    })
  }

  private transformAngleToWcs(angle: number, matrix: AcGeMatrix2d) {
    const elements = matrix.elements
    const x = elements[0] * Math.cos(angle) + elements[3] * Math.sin(angle)
    const y = elements[1] * Math.cos(angle) + elements[4] * Math.sin(angle)
    return Math.atan2(y, x)
  }

  /**
   * @inheritdoc
   */
  subWorldDraw(renderer: AcGiRenderer) {
    const presentation = this.resolveAnnotativePresentation()
    const ocsToWcs = this.getOcsToWcsProjectionMatrix()
    const savedScale = this._patternScale
    const savedSet = this._patternScaleSet
    this._patternScale = presentation.patternScale
    this._patternScaleSet = true
    try {
      this.updatePredefinedPatternDefinitionLines()
      const { definitionLines, patternAngle } = this.getRenderablePatternLines()
      const traits = renderer.subEntityTraits
      traits.fillType = {
        solidFill: this.isSolidFill,
        patternAngle: ocsToWcs ? 0 : patternAngle,
        definitionLines: ocsToWcs
          ? this.transformDefinitionLinesToWcs(
              ocsToWcs,
              definitionLines,
              patternAngle
            )
          : definitionLines,
        backgroundColor: this.backgroundColor?.clone(),
        gradient: this.isGradient
          ? {
              name: this.gradientName,
              angle: ocsToWcs
                ? this.transformAngleToWcs(this.gradientAngle, ocsToWcs)
                : this.gradientAngle,
              shift: this.gradientShift,
              oneColorMode: this.gradientOneColorMode,
              shadeTintValue: this.shadeTintValue,
              startColor: this.gradientStartColor,
              endColor: this.gradientEndColor
            }
          : undefined
      }
      const areas = this.buildAreasFromLoops()
      const renderArea = (area: AcGeArea2d) =>
        ocsToWcs ? area.clone().transform(ocsToWcs) : area
      let drawable
      if (areas.length === 0) {
        // Empty hatch (no loops): keep drawing an empty area so traits still
        // apply. Stored non-fillable scraps must not fall back to raw `_geo`
        // — that reintroduces the huge bogus fill this filter removes.
        if (this._geo.loops.length > 0) {
          return undefined
        }
        drawable = renderer.area(renderArea(this._geo))
      } else if (areas.length === 1) {
        drawable = renderer.area(renderArea(areas[0]))
      } else {
        const entities = areas.map(area => renderer.area(renderArea(area)))
        drawable = renderer.group(entities)
      }
      if (drawable && this.annotative) {
        let info = presentation.annotationScale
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
    } finally {
      this._patternScale = savedScale
      this._patternScaleSet = savedSet
      this.updatePredefinedPatternDefinitionLines()
    }
  }

  /**
   * Explodes this hatch like AutoCAD EXPLODE: a pattern hatch becomes the
   * individual pattern lines clipped to its boundary (dots become points),
   * placed in the hatch plane and carrying the hatch's properties. The
   * boundary itself is not part of the result.
   *
   * Solid-fill and gradient hatches have no pattern lines and cannot be
   * exploded.
   */
  protected override subExplode(): AcDbEntity[] | undefined {
    if (this.isSolidFill || this.isGradient) return undefined
    const presentation = this.resolveAnnotativePresentation()
    const savedScale = this._patternScale
    const savedSet = this._patternScaleSet
    this._patternScale = presentation.patternScale
    this._patternScaleSet = true
    try {
      this.updatePredefinedPatternDefinitionLines()
      const { definitionLines, patternAngle } = this.getRenderablePatternLines()
      if (definitionLines.length === 0) return undefined
      const options = acdbDrawTessellateOptions({
        context: { database: this.database }
      })
      const areas = this.buildAreasFromLoops()
      if (areas.length === 0) return undefined
      const toWcs = (x: number, y: number) =>
        acgeTransformOcsPointToWcs({ x, y, z: this._elevation }, this._normal)

      const parts: AcDbEntity[] = []
      for (const area of areas) {
        const loops = area.tessellate(options)
        for (const [a, b] of acdbTessellateHatchPattern(
          loops,
          definitionLines,
          patternAngle
        )) {
          let part: AcDbEntity
          if (a.x === b.x && a.y === b.y) {
            const point = new AcDbPoint()
            point.position = toWcs(a.x, a.y)
            part = point
          } else {
            part = new AcDbLine(toWcs(a.x, a.y), toWcs(b.x, b.y))
          }
          parts.push(part.setPropertiesFrom(this))
        }
      }
      return parts
    } finally {
      this._patternScale = savedScale
      this._patternScaleSet = savedSet
      this.updatePredefinedPatternDefinitionLines()
    }
  }

  /**
   * Transforms this hatch by the specified matrix.
   */
  transformBy(matrix: AcGeMatrix3d) {
    const te = matrix.elements
    const matrix2d = new AcGeMatrix2d(
      te[0],
      te[4],
      te[12],
      te[1],
      te[5],
      te[13],
      0,
      0,
      1
    )
    this._geo.transform(matrix2d)
    this.invalidateAreasFromLoopsCache()
    this._elevation = new AcGePoint3d(0, 0, this._elevation).applyMatrix4(
      matrix
    ).z
    this._normal.transformDirection(matrix)
    if (this._normal.lengthSq() > 0) {
      this._normal.normalize()
    }
    this._originPoint.applyMatrix2d(matrix2d)

    const xAxis = new AcGePoint3d(1, 0, 0).applyMatrix4(matrix)
    const origin = new AcGePoint3d().applyMatrix4(matrix)
    const xVector = new AcGePoint3d(xAxis).sub(origin)
    if (xVector.length() > 0) {
      const rotation = Math.atan2(xVector.y, xVector.x)
      this._patternAngle = this.getEffectivePatternAngle() + rotation
      this._gradientAngle += rotation
      this._patternScale = this.getEffectivePatternScale() * xVector.length()
      this._patternAngleSet = true
      this._patternScaleSet = true
      this.updatePredefinedPatternDefinitionLines()
    }
    this.transformExplicitDefinitionLines(matrix2d)
    return this
  }

  /**
   * Transforms definition lines that were read from a file or assigned
   * directly. Unlike lines expanded from the bundled PAT library, they are
   * not regenerated from {@link patternScale} / {@link patternAngle}: they
   * hold the pattern origin, angle, row offset and dashes in world units, so
   * they must move, rotate and scale with the boundary to keep the pattern
   * attached to the hatch.
   *
   * @param matrix - The 2D (OCS) part of the hatch transformation.
   */
  private transformExplicitDefinitionLines(matrix: AcGeMatrix2d) {
    if (this._definitionLinesAutoGenerated) return
    if (this._definitionLines.length === 0) return

    const e = matrix.elements
    const transformVector = (x: number, y: number) => ({
      x: e[0] * x + e[3] * y,
      y: e[1] * x + e[4] * y
    })
    const dashScale = Math.sqrt(Math.abs(e[0] * e[4] - e[3] * e[1]))
    this._definitionLines = this._definitionLines.map(line => {
      const direction = transformVector(
        Math.cos(line.angle),
        Math.sin(line.angle)
      )
      return {
        angle: Math.atan2(direction.y, direction.x),
        base: new AcGePoint2d(line.base).applyMatrix2d(matrix),
        offset: transformVector(line.offset.x, line.offset.y),
        dashLengths: line.dashLengths.map(length => length * dashScale)
      }
    })
  }

  /**
   * Writes path-level source-boundary count (97) and soft pointers (330).
   */
  private writePathSourceIds(
    filer: AcDbDxfFiler,
    sources: ReadonlyArray<AcDbObjectId>
  ) {
    filer.writeInt16(97, sources.length)
    for (const id of sources) {
      filer.writeObjectId(330, id)
    }
  }

  /**
   * Writes DXF fields for this object.
   *
   * @param filer - DXF output writer.
   * @returns The instance (for chaining).
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    const loops = this._geo.loops
    const patternName = this.getEffectivePatternName()
    const patternAngle = this.getEffectivePatternAngle()
    const patternScale = this.getEffectivePatternScale()
    this.updatePredefinedPatternDefinitionLines(patternName, patternScale)
    filer.writeSubclassMarker('AcDbHatch')
    filer.writePoint3d(10, { x: 0, y: 0, z: this.elevation })
    filer.writeVector3d(210, this.normal)
    filer.writeString(
      2,
      patternName ||
        (this.isSolidFill ? HATCH_PATTERN_SOLID : HATCH_PATTERN_USER)
    )
    filer.writeInt16(70, this.isSolidFill ? 1 : 0)
    filer.writeInt16(71, this.getEffectiveAssociative() ? 1 : 0)
    filer.writeInt16(91, loops.length)
    loops.forEach((loop, index) => {
      const pathSources = this._pathSourceIds[index] ?? []

      if (loop instanceof AcGePolyline2d) {
        const vertices = loop.vertices
        const hasBulge = vertices.some(vertex => (vertex.bulge ?? 0) !== 0)
        const boundaryFlag = this.boundaryPathTypeFlagForExport(index, loop)

        filer.writeInt16(92, boundaryFlag)
        filer.writeInt16(72, hasBulge ? 1 : 0)
        filer.writeInt16(73, loop.closed ? 1 : 0)
        filer.writeInt16(93, vertices.length)
        for (const vertex of vertices) {
          filer.writePoint2d(10, vertex)
          if (hasBulge) {
            filer.writeDouble(42, vertex.bulge ?? 0)
          }
        }
        this.writePathSourceIds(filer, pathSources)
        return
      }

      if (loop instanceof AcGeLoop2d) {
        const boundaryFlag = this.boundaryPathTypeFlagForExport(index, loop)
        filer.writeInt16(92, boundaryFlag)
        filer.writeInt16(93, loop.numberOfEdges)

        for (const edge of loop.curves) {
          if (edge instanceof AcGeLine2d) {
            filer.writeInt16(72, 1)
            filer.writePoint2d(10, edge.startPoint)
            filer.writePoint2d(11, edge.endPoint)
            continue
          }

          if (edge instanceof AcGeCircArc2d) {
            filer.writeInt16(72, 2)
            filer.writePoint2d(10, edge.center)
            filer.writeDouble(40, edge.radius)
            // A full-circle edge normalizes to start == end (0 ≡ 2π) in
            // AcGeCircArc2d. Writing both verbatim emits a degenerate
            // zero-length arc; strict DXF readers (ezdxf, AutoCAD) then treat
            // the boundary as open and drop the fill. A closed arc edge in a
            // hatch boundary loop can only be a full circle — restore the
            // 360° span.
            filer.writeAngle(50, edge.startAngle)
            filer.writeAngle(
              51,
              edge.closed ? edge.startAngle + Math.PI * 2 : edge.endAngle
            )
            filer.writeInt16(73, edge.clockwise ? 0 : 1)
            continue
          }

          if (edge instanceof AcGeEllipseArc2d) {
            filer.writeInt16(72, 3)
            filer.writePoint2d(10, edge.center)
            const majorAxisVector = new AcGePoint2d(
              edge.majorAxisRadius * Math.cos(edge.rotation),
              edge.majorAxisRadius * Math.sin(edge.rotation)
            )
            filer.writePoint2d(11, majorAxisVector)
            const ratio =
              edge.majorAxisRadius === 0
                ? 0
                : edge.minorAxisRadius / edge.majorAxisRadius
            filer.writeDouble(40, ratio)
            // Same full-span restore as circular arcs: a closed ellipse edge
            // (start ≡ end mod 2π, including the constructor's 0..2π form
            // where deltaAngle normalizes to 0) must write a 360° span, or
            // strict DXF readers treat the boundary as open and drop the fill.
            filer.writeAngle(50, edge.startAngle)
            filer.writeAngle(
              51,
              edge.closed ? edge.startAngle + Math.PI * 2 : edge.endAngle
            )
            filer.writeInt16(73, edge.clockwise ? 0 : 1)
            continue
          }

          if (edge instanceof AcGeSpline3d) {
            const knots = edge.knots
            const controlPoints = edge.controlPoints
            const weights = edge.weights
            const fitPoints = edge.fitPoints
            const isRational = weights.some(weight => weight !== 1)

            filer.writeInt16(72, 4)
            filer.writeInt16(94, edge.degree)
            filer.writeInt16(73, isRational ? 1 : 0)
            filer.writeInt16(74, edge.closed ? 1 : 0)
            filer.writeInt16(95, knots.length)
            filer.writeInt16(96, controlPoints.length)
            knots.forEach(knot => filer.writeDouble(40, knot))
            controlPoints.forEach((point, pointIndex) => {
              filer.writePoint2d(10, point)
              if (isRational) {
                filer.writeDouble(42, weights[pointIndex] ?? 1)
              }
            })
            filer.writeInt16(97, fitPoints?.length ?? 0)
            fitPoints?.forEach(point => filer.writePoint2d(11, point))
          }
        }

        this.writePathSourceIds(filer, pathSources)
      }
    })
    filer.writeInt16(75, this.hatchStyle)
    filer.writeInt16(76, this.patternType)
    filer.writeAngle(52, patternAngle)
    filer.writeDouble(41, patternScale)
    filer.writeInt16(77, 0)
    filer.writeInt16(78, this.definitionLines.length)
    this.getDxfDefinitionLines(patternAngle).forEach(line => {
      // Hatch pattern lines use 43/44 and 45/46 (not code+10 point pairs).
      filer.writeAngle(53, line.angle)
      filer.writeDouble(43, line.base.x)
      filer.writeDouble(44, line.base.y)
      filer.writeDouble(45, line.offset.x)
      filer.writeDouble(46, line.offset.y)
      filer.writeInt16(79, line.dashLengths.length)
      line.dashLengths.forEach(length => filer.writeDouble(49, length))
    })
    if (this._pixelSize != null) {
      filer.writeDouble(47, this._pixelSize)
    }
    // Gradient fill parameters (DXF group 460 is radians, not degrees).
    if (this.isGradient) {
      filer.writeInt16(450, this._hatchObjectType)
      filer.writeInt16(451, 0)
      filer.writeDouble(460, this._gradientAngle)
      filer.writeDouble(461, this._gradientShift)
      filer.writeInt16(452, this._gradientOneColorMode ? 1 : 0)
      filer.writeDouble(462, this._shadeTintValue)
      const startColor = this._gradientStartColor
      const endColor = this._gradientEndColor
      const colorCount =
        startColor != null && endColor != null
          ? 2
          : startColor != null || endColor != null
            ? 1
            : 0
      filer.writeInt16(453, colorCount)
      const writeGradientColor = (position: number, rgb: number) => {
        filer.writeDouble(463, position)
        const aci = AcCmColorUtil.getIndexByColor(rgb)
        if (aci != null) {
          filer.writeInt16(63, aci)
        }
        filer.writeInt32(421, rgb)
      }
      if (startColor != null) {
        writeGradientColor(0, startColor)
      }
      if (endColor != null) {
        writeGradientColor(1, endColor)
      }
      filer.writeString(470, this.gradientName)
    }
    // TODO: Write the number of seed points
    filer.writeInt16(98, 0)
    return this
  }

  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbHatch')

    this.definitionLines.length = 0

    type PendingVertex = { x: number; y: number; bulge?: number }
    type EdgeBuilder =
      | { kind: 'line'; sx: number; sy: number; ex: number; ey: number }
      | {
          kind: 'arc'
          cx: number
          cy: number
          radius: number
          startDeg: number
          endDeg: number
          isCcw: boolean
        }
      | {
          kind: 'ellipse'
          cx: number
          cy: number
          mx: number
          my: number
          ratio: number
          startDeg: number
          endDeg: number
          isCcw: boolean
        }
      | {
          kind: 'spline'
          degree: number
          rational: boolean
          closed: boolean
          knots: number[]
          controlPoints: { x: number; y: number; weight?: number }[]
          fitPoints: { x: number; y: number }[]
          expectedKnots: number
          expectedControls: number
          expectedFits: number
          /** True after the spline-edge fit-count (group 97) has been consumed. */
          fitCountSeen: boolean
        }

    let elevation = this.elevation
    let nx = this.normal.x
    let ny = this.normal.y
    let nz = this.normal.z
    let patternAngleDeg = (this.patternAngle * 180) / Math.PI
    let boundaryFlag = 0
    let isPolylineBoundary = false
    let hasBulge = false
    let polyClosed = false
    let expectedVertices = 0
    let expectedEdges = 0
    let pendingVertices: PendingVertex[] = []
    let pendingVertex: PendingVertex | null = null
    let edges: EdgeBuilder[] = []
    let currentEdge: EdgeBuilder | null = null
    let edgePhase: 'type' | 'line-end' | 'arc' | 'ellipse' | 'spline' = 'type'
    let loopsRemaining = 0
    let inPatternLines = false
    let currentPatternLine: AcGiHatchPatternLine | null = null
    let expectedDashes = 0
    void expectedDashes
    let afterBoundaries = false
    let gradientColorIndex = 0
    let pendingGradientAci: number | undefined
    /** Remaining source-boundary soft-pointers (330) for the path just flushed. */
    let pendingSourceCount = 0
    let pendingSourcePathIndex = -1

    const applyGradientRgb = (rgb: number) => {
      if (gradientColorIndex === 0) {
        this.gradientStartColor = rgb
      } else {
        this.gradientEndColor = rgb
      }
      gradientColorIndex++
      pendingGradientAci = undefined
    }

    const flushPendingGradientAci = () => {
      if (pendingGradientAci == null) return
      const rgb = AcCmColorUtil.getColorByIndex(pendingGradientAci)
      if (rgb != null) {
        applyGradientRgb(rgb)
      } else {
        pendingGradientAci = undefined
      }
    }

    const flushVertex = () => {
      if (pendingVertex) {
        pendingVertices.push(pendingVertex)
        pendingVertex = null
      }
    }

    const flushPolylineLoop = () => {
      flushVertex()
      if (pendingVertices.length === 0) return
      const polyline = new AcGePolyline2d()
      polyline.closed = polyClosed
      pendingVertices.forEach((vertex, index) => {
        polyline.addVertexAt(index, {
          x: vertex.x,
          y: vertex.y,
          bulge: vertex.bulge ?? 0
        })
      })
      this.add(polyline, boundaryFlag)
      pendingVertices = []
    }

    const flushEdgeLoop = () => {
      if (edges.length === 0) return
      const built: import('@mlightcad/geometry-engine').AcGeLoop2dType[] = []
      // Convert edges to geometry types (mirrors AcDbEntityConverter.convertHatch).
      const geoEdges: (
        | AcGeLine2d
        | AcGeCircArc2d
        | AcGeEllipseArc2d
        | AcGeSpline3d
      )[] = []
      for (const edge of edges) {
        if (edge.kind === 'line') {
          geoEdges.push(
            new AcGeLine2d(
              { x: edge.sx, y: edge.sy },
              { x: edge.ex, y: edge.ey }
            )
          )
        } else if (edge.kind === 'arc') {
          geoEdges.push(
            new AcGeCircArc2d(
              { x: edge.cx, y: edge.cy },
              edge.radius,
              (edge.startDeg * Math.PI) / 180,
              (edge.endDeg * Math.PI) / 180,
              !edge.isCcw
            )
          )
        } else if (edge.kind === 'ellipse') {
          const majorAxisRadius = Math.hypot(edge.mx, edge.my)
          const minorAxisRadius = majorAxisRadius * edge.ratio
          let startAngle = (edge.startDeg * Math.PI) / 180
          let endAngle = (edge.endDeg * Math.PI) / 180
          const rotation = Math.atan2(edge.my, edge.mx)
          if (!edge.isCcw) {
            startAngle = Math.PI * 2 - startAngle
            endAngle = Math.PI * 2 - endAngle
          }
          geoEdges.push(
            new AcGeEllipseArc2d(
              { x: edge.cx, y: edge.cy, z: 0 },
              majorAxisRadius,
              minorAxisRadius,
              startAngle,
              endAngle,
              !edge.isCcw,
              rotation
            )
          )
        } else {
          const spline = AcGeSpline3d.fromDwgSplineEdge({
            degree: edge.degree,
            numberOfControlPoints: edge.controlPoints.length,
            numberOfKnots: edge.knots.length,
            numberOfFitData: edge.fitPoints.length,
            knots: edge.knots,
            controlPoints: edge.controlPoints.map(p => ({
              x: p.x,
              y: p.y,
              z: 0,
              weight: edge.rational ? (p.weight ?? 1) : undefined
            })),
            fitDatum: edge.fitPoints.map(p => ({ x: p.x, y: p.y, z: 0 })),
            startTangent: null,
            endTangent: null
          })
          if (spline) geoEdges.push(spline)
        }
      }
      // One hatch boundary path is one closed cycle. Drop open associative
      // debris instead of concatenating disconnected edges into one fill.
      for (const loop of AcGeLoop2d.assembleHatchBoundaryLoops(geoEdges)) {
        this.add(loop, boundaryFlag)
      }
      void built
      edges = []
      currentEdge = null
    }

    const flushCurrentLoop = () => {
      if (isPolylineBoundary) {
        flushPolylineLoop()
      } else {
        flushEdgeLoop()
      }
    }

    /** Commit the in-progress edge into `edges` before ending a path. */
    const commitCurrentEdge = () => {
      if (currentEdge) {
        edges.push(currentEdge)
        currentEdge = null
      }
    }

    /**
     * Finish the current path after geometry (and optional 330 sources) are in.
     */
    const finishPathAfterSources = () => {
      pendingSourceCount = 0
      pendingSourcePathIndex = -1
      loopsRemaining = Math.max(0, loopsRemaining - 1)
      if (loopsRemaining === 0) {
        afterBoundaries = true
      }
    }

    /**
     * End the current boundary path (source-boundary count / next path).
     * Matches dxf-json: spline edge owns its own group 97 (fit count); the
     * following group 97 is the path-level source-boundary object count.
     * When that count is non-zero, geometry is flushed first and subsequent
     * group-330 soft pointers are collected before finishing the path.
     */
    const beginPathSourceCollection = (sourceCount: number) => {
      const loopCountBefore = this._geo.loops.length
      commitCurrentEdge()
      flushCurrentLoop()
      const pathIndex = this._geo.loops.length - 1
      // Only attach soft-pointers when this path actually produced a loop.
      // An empty path must not steal the previous path's index.
      if (
        sourceCount > 0 &&
        pathIndex >= 0 &&
        this._geo.loops.length > loopCountBefore
      ) {
        pendingSourceCount = sourceCount
        pendingSourcePathIndex = pathIndex
        while (this._pathSourceIds.length <= pathIndex) {
          this._pathSourceIds.push([])
        }
        this._pathSourceIds[pathIndex] = []
        return
      }
      finishPathAfterSources()
    }

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)

      // Pattern definition lines after boundaries.
      if (inPatternLines || afterBoundaries) {
        switch (code) {
          case 75:
            this.hatchStyle = n as AcDbHatchStyle
            afterBoundaries = true
            break
          case 76:
            this.patternType = n as AcDbHatchPatternType
            break
          case 52:
            patternAngleDeg = n
            break
          case 41:
            this.patternScale = n
            break
          case 77:
            break
          case 78:
            inPatternLines = true
            break
          case 53:
            if (currentPatternLine) {
              this.definitionLines.push(currentPatternLine)
            } else if (this._definitionLinesAutoGenerated) {
              // Group codes 2/76/41 come before the pattern lines and expand
              // the bundled PAT entry; the file's own lines replace it.
              // Keeping both drew two interleaved families of strokes.
              this._definitionLines = []
              this._definitionLinesAutoGenerated = false
              this._definitionLinesPatternName = ''
              this._definitionLinesPatternScale = 1
            }
            currentPatternLine = {
              angle: (n * Math.PI) / 180,
              base: { x: 0, y: 0 },
              offset: { x: 0, y: 0 },
              dashLengths: []
            }
            break
          case 43:
            if (currentPatternLine) currentPatternLine.base.x = n
            break
          case 44:
            if (currentPatternLine) currentPatternLine.base.y = n
            break
          case 45:
            if (currentPatternLine) currentPatternLine.offset.x = n
            break
          case 46:
            if (currentPatternLine) currentPatternLine.offset.y = n
            break
          case 79:
            expectedDashes = n
            break
          case 49:
            if (currentPatternLine) {
              currentPatternLine.dashLengths.push(n)
            }
            break
          case 47:
            this.pixelSize = n
            break
          case 99:
            // MPolygon-only: number of degenerate boundary paths; not
            // applicable to HATCH entities.
            break
          case 450:
            this.hatchObjectType = n as AcDbHatchObjectType
            this.gradientStartColor = undefined
            this.gradientEndColor = undefined
            gradientColorIndex = 0
            pendingGradientAci = undefined
            break
          case 451:
            break
          case 452:
            this.gradientOneColorMode = n !== 0
            break
          case 453:
            // Number of gradient colors (0 or 2); colors follow via 463/63/421.
            break
          case 460:
            // DXF group 460 stores gradient rotation in radians.
            this.gradientAngle = n
            break
          case 461:
            this.gradientShift = n
            break
          case 462:
            this.shadeTintValue = n
            break
          case 463:
            flushPendingGradientAci()
            break
          case 63:
            // Gradient color ACI (optional when true-color 421 follows).
            pendingGradientAci = n
            break
          case 421:
            applyGradientRgb(n)
            break
          case 470:
            flushPendingGradientAci()
            this.gradientName = String(item.value)
            break
          case 98:
            // Seed point count — skip seed points.
            break
          case 10:
          case 20:
            // Seed points after 98 — ignore.
            break
          default:
            break
        }
        continue
      }

      switch (code) {
        case 10:
          if (
            isPolylineBoundary ||
            (currentEdge &&
              currentEdge.kind !== 'line' &&
              currentEdge.kind !== 'arc' &&
              currentEdge.kind !== 'ellipse' &&
              currentEdge.kind !== 'spline')
          ) {
            // handled below in boundary context
          }
          if (loopsRemaining > 0 && isPolylineBoundary) {
            flushVertex()
            pendingVertex = { x: n, y: 0 }
          } else if (currentEdge?.kind === 'line' && edgePhase === 'type') {
            currentEdge.sx = n
          } else if (currentEdge?.kind === 'arc') {
            currentEdge.cx = n
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.cx = n
          } else if (currentEdge?.kind === 'spline') {
            currentEdge.controlPoints.push({ x: n, y: 0 })
          } else if (loopsRemaining <= 0) {
            // Elevation point (0,0,elevation) or seed — use z via 30.
          }
          // First 10 before boundaries is elevation origin x (ignored).
          break
        case 20:
          if (loopsRemaining > 0 && isPolylineBoundary && pendingVertex) {
            pendingVertex.y = n
          } else if (currentEdge?.kind === 'line' && edgePhase === 'type') {
            currentEdge.sy = n
          } else if (currentEdge?.kind === 'arc') {
            currentEdge.cy = n
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.cy = n
          } else if (
            currentEdge?.kind === 'spline' &&
            currentEdge.controlPoints.length > 0
          ) {
            currentEdge.controlPoints[currentEdge.controlPoints.length - 1]!.y =
              n
          }
          break
        case 30:
          if (loopsRemaining <= 0 && !afterBoundaries) {
            elevation = n
          }
          break
        case 2:
          this.patternName = String(item.value)
          break
        case 70:
          this.isSolidFill = n !== 0
          break
        case 71:
          this.associative = n !== 0
          break
        case 91:
          loopsRemaining = n
          break
        case 92:
          if (
            loopsRemaining > 0 &&
            (pendingVertices.length > 0 || edges.length > 0 || currentEdge)
          ) {
            commitCurrentEdge()
            flushCurrentLoop()
          }
          boundaryFlag = n
          isPolylineBoundary = (boundaryFlag & 0x02) !== 0
          hasBulge = false
          polyClosed = false
          expectedVertices = 0
          expectedEdges = 0
          pendingVertices = []
          edges = []
          currentEdge = null
          edgePhase = 'type'
          break
        case 72:
          if (isPolylineBoundary) {
            hasBulge = n !== 0
          } else {
            // Edge type.
            commitCurrentEdge()
            if (n === 1) {
              currentEdge = {
                kind: 'line',
                sx: 0,
                sy: 0,
                ex: 0,
                ey: 0
              }
              edgePhase = 'type'
            } else if (n === 2) {
              currentEdge = {
                kind: 'arc',
                cx: 0,
                cy: 0,
                radius: 0,
                startDeg: 0,
                endDeg: 0,
                isCcw: true
              }
            } else if (n === 3) {
              currentEdge = {
                kind: 'ellipse',
                cx: 0,
                cy: 0,
                mx: 0,
                my: 0,
                ratio: 1,
                startDeg: 0,
                endDeg: 0,
                isCcw: true
              }
            } else if (n === 4) {
              currentEdge = {
                kind: 'spline',
                degree: 3,
                rational: false,
                closed: false,
                knots: [],
                controlPoints: [],
                fitPoints: [],
                expectedKnots: 0,
                expectedControls: 0,
                expectedFits: 0,
                fitCountSeen: false
              }
            } else {
              currentEdge = null
            }
          }
          break
        case 73:
          if (isPolylineBoundary) {
            polyClosed = n !== 0
          } else if (currentEdge?.kind === 'arc') {
            currentEdge.isCcw = n !== 0
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.isCcw = n !== 0
          } else if (currentEdge?.kind === 'spline') {
            currentEdge.rational = n !== 0
          }
          break
        case 74:
          if (currentEdge?.kind === 'spline') {
            currentEdge.closed = n !== 0
          }
          break
        case 93:
          if (isPolylineBoundary) {
            expectedVertices = n
          } else {
            expectedEdges = n
          }
          void expectedVertices
          void expectedEdges
          break
        case 42:
          if (isPolylineBoundary && hasBulge && pendingVertex) {
            pendingVertex.bulge = n
          } else if (
            currentEdge?.kind === 'spline' &&
            currentEdge.rational &&
            currentEdge.controlPoints.length > 0
          ) {
            currentEdge.controlPoints[
              currentEdge.controlPoints.length - 1
            ]!.weight = n
          }
          break
        case 11:
          if (currentEdge?.kind === 'line') {
            currentEdge.ex = n
            edgePhase = 'line-end'
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.mx = n
          } else if (currentEdge?.kind === 'spline') {
            currentEdge.fitPoints.push({ x: n, y: 0 })
          }
          break
        case 21:
          if (currentEdge?.kind === 'line') {
            currentEdge.ey = n
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.my = n
          } else if (
            currentEdge?.kind === 'spline' &&
            currentEdge.fitPoints.length > 0
          ) {
            currentEdge.fitPoints[currentEdge.fitPoints.length - 1]!.y = n
          }
          break
        case 40:
          if (currentEdge?.kind === 'arc') {
            currentEdge.radius = n
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.ratio = n
          } else if (currentEdge?.kind === 'spline') {
            currentEdge.knots.push(n)
          }
          break
        case 50:
          if (currentEdge?.kind === 'arc') {
            currentEdge.startDeg = n
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.startDeg = n
          }
          break
        case 51:
          if (currentEdge?.kind === 'arc') {
            currentEdge.endDeg = n
          } else if (currentEdge?.kind === 'ellipse') {
            currentEdge.endDeg = n
          }
          break
        case 94:
          if (currentEdge?.kind === 'spline') {
            currentEdge.degree = n
          }
          break
        case 95:
          if (currentEdge?.kind === 'spline') {
            currentEdge.expectedKnots = n
          }
          break
        case 96:
          if (currentEdge?.kind === 'spline') {
            currentEdge.expectedControls = n
          }
          break
        case 97:
          // Spline edges carry their own group 97 (fit-point count), which may
          // be 0. The next group 97 is the path-level source-boundary count
          // (dxf-json: SplineEdgeSnippets vs CommonBoundaryPathDataSnippets).
          if (
            currentEdge?.kind === 'spline' &&
            !currentEdge.fitCountSeen &&
            (currentEdge.controlPoints.length > 0 ||
              currentEdge.knots.length > 0)
          ) {
            currentEdge.expectedFits = n
            currentEdge.fitCountSeen = true
            break
          }
          beginPathSourceCollection(Math.max(0, n))
          break
        case 330:
          // Path-level soft pointers to source boundary objects. Only valid
          // while collecting after a non-zero path-level group 97.
          if (pendingSourceCount > 0 && pendingSourcePathIndex >= 0) {
            const handle = String(item.value ?? '')
            if (handle) {
              this._pathSourceIds[pendingSourcePathIndex].push(handle)
            }
            pendingSourceCount--
            if (pendingSourceCount === 0) {
              finishPathAfterSources()
            }
            break
          }
          break
        case 75:
          // Pattern section begins. If we were still collecting path-source
          // soft-pointers, finish that path first so loopsRemaining stays
          // consistent even when the DXF omits some 330s.
          if (pendingSourceCount > 0) {
            finishPathAfterSources()
          }
          commitCurrentEdge()
          flushCurrentLoop()
          loopsRemaining = 0
          afterBoundaries = true
          this.hatchStyle = n as AcDbHatchStyle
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
        default:
          break
      }
    }

    if (currentEdge) {
      edges.push(currentEdge)
      currentEdge = null
    }
    flushCurrentLoop()
    if (currentPatternLine) {
      this.definitionLines.push(currentPatternLine)
    }
    flushPendingGradientAci()
    this.elevation = elevation
    const extrusion = new AcGeVector3d(nx, ny, nz)
    if (extrusion.lengthSq() > 0) {
      this.normal = extrusion
    }
    this.patternAngle = (patternAngleDeg * Math.PI) / 180
    this.notifyAssociationIndex()
    return this
  }
}
