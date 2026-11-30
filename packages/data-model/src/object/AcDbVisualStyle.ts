import { AcGiVisualStyleType } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbObject } from '../base/AcDbObject.js'

/**
 * Nongraphical `VISUALSTYLE` / `AcDbVisualStyle` object stored under
 * `ACAD_VISUALSTYLE`.
 *
 * Maps the Autodesk DXF VISUALSTYLE group codes. Modern AutoCAD files may
 * interleave extra property-flag groups (e.g. 177); those are ignored on read.
 * The first group **2** is the description/name and the first group **70** is
 * the {@link AcGiVisualStyleType}.
 *
 * @see https://help.autodesk.com/cloudhelp/2020/ENU/AutoCAD-DXF/files/GUID-8A8BF2C4-FC56-44EC-A8C4-A60CE33A530C.htm
 */
export class AcDbVisualStyle extends AcDbObject {
  private _description = ''
  private _type: AcGiVisualStyleType = AcGiVisualStyleType.Wireframe2D
  private _typeAssigned = false

  private _faceLightingModel = 1
  private _faceLightingQuality = 1
  private _faceColorMode = 1
  private _faceModifiers = 0
  private _faceOpacityLevel = 1
  private _faceSpecularLevel = 0
  private _color = 7
  private _faceStyleMonoColor = 0

  private _edgeStyleModel = 1
  private _edgeStyle = 0
  private _edgeIntersectionColor = 7
  private _edgeObscuredColor = 7
  private _edgeObscuredLinetype = 0
  private _edgeIntersectionLinetype = 0
  private _edgeCreaseAngle = 0
  private _edgeModifiers = 0
  private _edgeColor = 7
  private _edgeOpacityLevel = 1
  private _edgeWidth = 1
  private _edgeOverhang = 0
  private _edgeJitter = 0
  private _edgeSilhouetteColor = 7
  private _edgeSilhouetteWidth = 0
  private _edgeHaloGap = 0
  private _edgeIsolines = 0
  private _edgeHidePrecision = false
  private _edgeStyleApply = 0

  private _displaySettings = 0
  private _brightness = 0
  private _shadowType = 0
  private _internalOnly = false

  /**
   * Style description / dictionary name (DXF group 2).
   *
   * Typically matches the `ACAD_VISUALSTYLE` entry key, e.g. `2dWireframe`,
   * `Realistic`, or `Wireframe`.
   */
  get description() {
    return this._description
  }
  set description(value: string) {
    this._description = value
  }

  /**
   * Visual style type (DXF group 70).
   *
   * Corresponds to {@link AcGiVisualStyleType} / ObjectARX
   * `AcGiVisualStyle::Type` (e.g. {@link AcGiVisualStyleType.Wireframe2D} = 4).
   */
  get type() {
    return this._type
  }
  set type(value: AcGiVisualStyleType) {
    this._type = value
    this._typeAssigned = true
  }

  /**
   * Face lighting model (DXF group 71).
   *
   * - `0` — Invisible
   * - `1` — Visible
   * - `2` — Phong
   * - `3` — Gooch
   */
  get faceLightingModel() {
    return this._faceLightingModel
  }
  set faceLightingModel(value: number) {
    this._faceLightingModel = value
  }

  /**
   * Face lighting quality (DXF group 72).
   *
   * - `0` — No lighting
   * - `1` — Per face lighting
   * - `2` — Per vertex lighting
   */
  get faceLightingQuality() {
    return this._faceLightingQuality
  }
  set faceLightingQuality(value: number) {
    this._faceLightingQuality = value
  }

  /**
   * Face color mode (DXF group 73).
   *
   * - `0` — No color
   * - `1` — Object color
   * - `2` — Background color
   * - `3` — Custom color
   * - `4` — Mono color
   * - `5` — Tinted
   * - `6` — Desaturated
   */
  get faceColorMode() {
    return this._faceColorMode
  }
  set faceColorMode(value: number) {
    this._faceColorMode = value
  }

  /**
   * Face modifiers bit flags (DXF group 90).
   *
   * - `0` — No modifiers
   * - `1` — Opacity
   * - `2` — Specular
   */
  get faceModifiers() {
    return this._faceModifiers
  }
  set faceModifiers(value: number) {
    this._faceModifiers = value
  }

  /**
   * Face opacity level (DXF group 40).
   *
   * Typically in the range 0–1 when opacity face modifiers are enabled.
   */
  get faceOpacityLevel() {
    return this._faceOpacityLevel
  }
  set faceOpacityLevel(value: number) {
    this._faceOpacityLevel = value
  }

  /**
   * Face specular level (DXF group 41).
   *
   * Controls specular highlight strength when specular face modifiers are on.
   */
  get faceSpecularLevel() {
    return this._faceSpecularLevel
  }
  set faceSpecularLevel(value: number) {
    this._faceSpecularLevel = value
  }

  /**
   * Style / face color as an ACI or indexed color (DXF groups 62 / 63).
   */
  get color() {
    return this._color
  }
  set color(value: number) {
    this._color = value
  }

  /**
   * Face style mono color as a 24-bit RGB value (DXF group 421).
   *
   * Used when {@link faceColorMode} is mono color.
   */
  get faceStyleMonoColor() {
    return this._faceStyleMonoColor
  }
  set faceStyleMonoColor(value: number) {
    this._faceStyleMonoColor = value
  }

  /**
   * Edge style model (DXF group 74).
   *
   * - `0` — No edges
   * - `1` — Isolines
   * - `2` — Facet edges
   */
  get edgeStyleModel() {
    return this._edgeStyleModel
  }
  set edgeStyleModel(value: number) {
    this._edgeStyleModel = value
  }

  /**
   * Edge style flags (DXF group 91).
   *
   * Selects which edge categories (intersection, obscured, silhouette, …)
   * participate in the style.
   */
  get edgeStyle() {
    return this._edgeStyle
  }
  set edgeStyle(value: number) {
    this._edgeStyle = value
  }

  /**
   * Edge intersection color as an ACI / indexed color (DXF group 64).
   */
  get edgeIntersectionColor() {
    return this._edgeIntersectionColor
  }
  set edgeIntersectionColor(value: number) {
    this._edgeIntersectionColor = value
  }

  /**
   * Edge obscured (hidden) color as an ACI / indexed color (DXF group 65).
   */
  get edgeObscuredColor() {
    return this._edgeObscuredColor
  }
  set edgeObscuredColor(value: number) {
    this._edgeObscuredColor = value
  }

  /**
   * Edge obscured linetype (DXF group 75).
   */
  get edgeObscuredLinetype() {
    return this._edgeObscuredLinetype
  }
  set edgeObscuredLinetype(value: number) {
    this._edgeObscuredLinetype = value
  }

  /**
   * Edge intersection linetype (DXF group 175).
   */
  get edgeIntersectionLinetype() {
    return this._edgeIntersectionLinetype
  }
  set edgeIntersectionLinetype(value: number) {
    this._edgeIntersectionLinetype = value
  }

  /**
   * Edge crease angle in degrees (DXF group 42).
   *
   * Faces whose dihedral angle is below this threshold may suppress crease
   * edges.
   */
  get edgeCreaseAngle() {
    return this._edgeCreaseAngle
  }
  set edgeCreaseAngle(value: number) {
    this._edgeCreaseAngle = value
  }

  /**
   * Edge modifiers bit flags (DXF group 92).
   *
   * Controls overhang, jitter, width, opacity, and related edge effects.
   */
  get edgeModifiers() {
    return this._edgeModifiers
  }
  set edgeModifiers(value: number) {
    this._edgeModifiers = value
  }

  /**
   * Edge color as an ACI / indexed color (DXF group 66).
   */
  get edgeColor() {
    return this._edgeColor
  }
  set edgeColor(value: number) {
    this._edgeColor = value
  }

  /**
   * Edge opacity level (DXF group 43).
   *
   * Typically in the range 0–1 when edge opacity modifiers are enabled.
   */
  get edgeOpacityLevel() {
    return this._edgeOpacityLevel
  }
  set edgeOpacityLevel(value: number) {
    this._edgeOpacityLevel = value
  }

  /**
   * Edge width (DXF group 76).
   */
  get edgeWidth() {
    return this._edgeWidth
  }
  set edgeWidth(value: number) {
    this._edgeWidth = value
  }

  /**
   * Edge overhang amount (DXF group 77).
   *
   * Extends edges slightly past their endpoints for a sketched look.
   */
  get edgeOverhang() {
    return this._edgeOverhang
  }
  set edgeOverhang(value: number) {
    this._edgeOverhang = value
  }

  /**
   * Edge jitter amount (DXF group 78).
   *
   * Adds hand-drawn wobble to edges (e.g. Sketchy style).
   */
  get edgeJitter() {
    return this._edgeJitter
  }
  set edgeJitter(value: number) {
    this._edgeJitter = value
  }

  /**
   * Edge silhouette color as an ACI / indexed color (DXF group 67).
   */
  get edgeSilhouetteColor() {
    return this._edgeSilhouetteColor
  }
  set edgeSilhouetteColor(value: number) {
    this._edgeSilhouetteColor = value
  }

  /**
   * Edge silhouette width (DXF group 79).
   */
  get edgeSilhouetteWidth() {
    return this._edgeSilhouetteWidth
  }
  set edgeSilhouetteWidth(value: number) {
    this._edgeSilhouetteWidth = value
  }

  /**
   * Edge halo gap (DXF group 170).
   *
   * Gap size where edges meet obscured geometry.
   */
  get edgeHaloGap() {
    return this._edgeHaloGap
  }
  set edgeHaloGap(value: number) {
    this._edgeHaloGap = value
  }

  /**
   * Number of edge isolines (DXF group 171).
   */
  get edgeIsolines() {
    return this._edgeIsolines
  }
  set edgeIsolines(value: number) {
    this._edgeIsolines = value
  }

  /**
   * Edge hide precision flag (DXF group 290).
   *
   * When true, hidden-edge calculation uses higher precision.
   */
  get edgeHidePrecision() {
    return this._edgeHidePrecision
  }
  set edgeHidePrecision(value: boolean) {
    this._edgeHidePrecision = value
  }

  /**
   * Edge style apply flag (DXF group 174).
   *
   * Controls whether edge style settings are applied to the display.
   */
  get edgeStyleApply() {
    return this._edgeStyleApply
  }
  set edgeStyleApply(value: number) {
    this._edgeStyleApply = value
  }

  /**
   * Display style display settings bit flags (DXF group 93).
   *
   * Controls background, materials, textures, and related display options.
   */
  get displaySettings() {
    return this._displaySettings
  }
  set displaySettings(value: number) {
    this._displaySettings = value
  }

  /**
   * Display brightness (DXF group 44).
   */
  get brightness() {
    return this._brightness
  }
  set brightness(value: number) {
    this._brightness = value
  }

  /**
   * Shadow type (DXF group 173).
   */
  get shadowType() {
    return this._shadowType
  }
  set shadowType(value: number) {
    this._shadowType = value
  }

  /**
   * Internal-use-only flag (DXF group 291).
   *
   * When true, AutoCAD treats the style as internal and may hide it from the
   * Visual Styles Manager.
   */
  get internalOnly() {
    return this._internalOnly
  }
  set internalOnly(value: boolean) {
    this._internalOnly = value
  }

  /**
   * Returns `true` when this style is AutoCAD **2dWireframe**, either by
   * {@link type} ({@link AcGiVisualStyleType.Wireframe2D}) or by
   * {@link description} name (case-insensitive).
   *
   * When DXF group 70 was not assigned, prefer a non-empty description over
   * the default {@link AcGiVisualStyleType.Wireframe2D} type so names like
   * `Realistic` are not treated as 2dWireframe.
   */
  is2dWireframe(): boolean {
    if (this._typeAssigned) {
      return this._type === AcGiVisualStyleType.Wireframe2D
    }
    const name = this._description.trim().toLowerCase()
    if (name) return name === '2dwireframe'
    return this._type === AcGiVisualStyleType.Wireframe2D
  }

  /**
   * Returns `true` when this style should draw meshes as edges only
   * (2D or 3D wireframe), by {@link type} or by {@link description} name
   * (`2dWireframe` / `Wireframe`, case-insensitive).
   *
   * Same assignment rule as {@link is2dWireframe}: an explicit type wins;
   * otherwise a non-empty description wins over the default type.
   */
  isWireframe(): boolean {
    if (this._typeAssigned) {
      return (
        this._type === AcGiVisualStyleType.Wireframe2D ||
        this._type === AcGiVisualStyleType.Wireframe3D
      )
    }
    const name = this._description.trim().toLowerCase()
    if (name) return name === '2dwireframe' || name === 'wireframe'
    return (
      this._type === AcGiVisualStyleType.Wireframe2D ||
      this._type === AcGiVisualStyleType.Wireframe3D
    )
  }

  /**
   * Writes DXF fields for this visual style (ObjectARX `dxfOutFields`).
   *
   * @param filer - DXF output writer.
   * @returns This instance (for chaining).
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbVisualStyle')
    filer.writeString(2, this._description)
    filer.writeInt16(70, this._type)
    filer.writeInt16(71, this._faceLightingModel)
    filer.writeInt16(72, this._faceLightingQuality)
    filer.writeInt16(73, this._faceColorMode)
    filer.writeInt32(90, this._faceModifiers)
    filer.writeDouble(40, this._faceOpacityLevel)
    filer.writeDouble(41, this._faceSpecularLevel)
    filer.writeInt16(62, this._color)
    filer.writeInt32(421, this._faceStyleMonoColor)
    filer.writeInt16(74, this._edgeStyleModel)
    filer.writeInt32(91, this._edgeStyle)
    filer.writeInt16(64, this._edgeIntersectionColor)
    filer.writeInt16(65, this._edgeObscuredColor)
    filer.writeInt16(75, this._edgeObscuredLinetype)
    filer.writeInt16(175, this._edgeIntersectionLinetype)
    filer.writeDouble(42, this._edgeCreaseAngle)
    filer.writeInt32(92, this._edgeModifiers)
    filer.writeInt16(66, this._edgeColor)
    filer.writeDouble(43, this._edgeOpacityLevel)
    filer.writeInt16(76, this._edgeWidth)
    filer.writeInt16(77, this._edgeOverhang)
    filer.writeInt16(78, this._edgeJitter)
    filer.writeInt16(67, this._edgeSilhouetteColor)
    filer.writeInt16(79, this._edgeSilhouetteWidth)
    filer.writeInt16(170, this._edgeHaloGap)
    filer.writeInt16(171, this._edgeIsolines)
    filer.writeBoolean(290, this._edgeHidePrecision)
    filer.writeInt16(174, this._edgeStyleApply)
    filer.writeInt32(93, this._displaySettings)
    filer.writeDouble(44, this._brightness)
    filer.writeInt16(173, this._shadowType)
    filer.writeBoolean(291, this._internalOnly)
    return this
  }

  /**
   * Reads DXF fields for this visual style (ObjectARX `dxfInFields`).
   *
   * The first group **2** is kept as {@link description}; the first group
   * **70** as {@link type}. Later repeated 70s from modern interleaved layouts
   * are ignored.
   *
   * @param filer - DXF input reader.
   * @returns This instance (for chaining).
   */
  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbVisualStyle')
    this._typeAssigned = false

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      if (code === 100) {
        filer.pushBackItem(item)
        break
      }
      const n = Number(item.value)
      switch (code) {
        case 2:
          if (!this._description) this._description = String(item.value)
          break
        case 70:
          // First 70 is type; later 70s appear in modern interleaved layouts.
          if (!this._typeAssigned) {
            this._type = n as AcGiVisualStyleType
            this._typeAssigned = true
          }
          break
        case 71:
          this._faceLightingModel = n
          break
        case 72:
          this._faceLightingQuality = n
          break
        case 73:
          this._faceColorMode = n
          break
        case 90:
          this._faceModifiers = n
          break
        case 40:
          this._faceOpacityLevel = n
          break
        case 41:
          this._faceSpecularLevel = n
          break
        case 62:
        case 63:
          this._color = n
          break
        case 421:
          this._faceStyleMonoColor = n
          break
        case 74:
          this._edgeStyleModel = n
          break
        case 91:
          this._edgeStyle = n
          break
        case 64:
          this._edgeIntersectionColor = n
          break
        case 65:
          this._edgeObscuredColor = n
          break
        case 75:
          this._edgeObscuredLinetype = n
          break
        case 175:
          this._edgeIntersectionLinetype = n
          break
        case 42:
          this._edgeCreaseAngle = n
          break
        case 92:
          this._edgeModifiers = n
          break
        case 66:
          this._edgeColor = n
          break
        case 43:
          this._edgeOpacityLevel = n
          break
        case 76:
          this._edgeWidth = n
          break
        case 77:
          this._edgeOverhang = n
          break
        case 78:
          this._edgeJitter = n
          break
        case 67:
          this._edgeSilhouetteColor = n
          break
        case 79:
          this._edgeSilhouetteWidth = n
          break
        case 170:
          this._edgeHaloGap = n
          break
        case 171:
          this._edgeIsolines = n
          break
        case 290:
          this._edgeHidePrecision = n !== 0
          break
        case 174:
          this._edgeStyleApply = n
          break
        case 93:
          this._displaySettings = n
          break
        case 44:
          this._brightness = n
          break
        case 173:
          this._shadowType = n
          break
        case 291:
          this._internalOnly = n !== 0
          break
        default:
          break
      }
    }
    return this
  }
}
