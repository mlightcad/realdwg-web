import { AcGeBox2d, AcGePoint3d } from '@mlightcad/geometry-engine'

/**
 * This class ised used to pass back information to the user about the viewing characteristics of the
 * current viewport.
 */
export class AcGiViewport {
  private _centerPoint: AcGePoint3d
  private _height: number
  private _width: number
  private _viewCenter: AcGePoint3d
  private _viewTarget: AcGePoint3d
  private _viewTwistAngle: number
  private _viewHeight: number
  private _number: number
  private _id: string
  private _groupId: string
  private _frozenLayerIds: string[]
  private _frozenLayers: string[]
  /** Annotation scale name for this viewport (e.g. `"1:50"`), when known. */
  private _annotationScaleName: string
  /**
   * Annotation scale factor (`drawingUnits / paperUnits`) for this viewport.
   * `0` means unset.
   */
  private _annotationScaleFactor: number
  /**
   * Paper-space clip polygon for a non-rectangular (VPCLIP) viewport.
   * Empty when the viewport uses its rectangular border.
   */
  private _clipBoundary: Array<{ x: number; y: number }>
  /** True when MVIEW / viewport Off hides model content. */
  private _viewportOff: boolean

  constructor() {
    this._number = -1
    this._id = ''
    this._groupId = ''
    this._centerPoint = new AcGePoint3d()
    this._height = 0
    this._width = 0
    this._viewCenter = new AcGePoint3d()
    this._viewTarget = new AcGePoint3d()
    this._viewTwistAngle = 0
    this._viewHeight = 0
    this._frozenLayerIds = []
    this._frozenLayers = []
    this._annotationScaleName = ''
    this._annotationScaleFactor = 0
    this._clipBoundary = []
    this._viewportOff = false
  }

  /**
   * The viewport ID number. If the viewport is inactive, -1 is returned.
   */
  get number() {
    return this._number
  }
  set number(value: number) {
    this._number = value
  }

  /**
   * The id of the viewport.
   */
  get id() {
    return this._id
  }
  set id(value: string) {
    this._id = value
  }

  /**
   * The id of the group which this viewport belongs to.
   */
  get groupId() {
    return this._groupId
  }
  set groupId(value: string) {
    this._groupId = value
  }

  /**
   * Soft-pointer object ids of layers frozen in this viewport (DXF group 331 /
   * VPLAYER). Empty when the viewport does not freeze any layers.
   */
  get frozenLayerIds() {
    return this._frozenLayerIds
  }
  set frozenLayerIds(value: string[]) {
    this._frozenLayerIds = [...value]
  }

  /**
   * Names of layers frozen in this viewport (resolved from
   * {@link frozenLayerIds}). Used by renderers to hide model-space layer
   * groups while drawing through the viewport.
   */
  get frozenLayers() {
    return this._frozenLayers
  }
  set frozenLayers(value: string[]) {
    this._frozenLayers = [...value]
  }

  /**
   * Annotation scale name for this viewport (from
   * `ASDK_XREC_ANNOTATION_SCALE_INFO`), e.g. `"1:50"`. Empty when unset.
   */
  get annotationScaleName() {
    return this._annotationScaleName
  }
  set annotationScaleName(value: string) {
    this._annotationScaleName = value ?? ''
  }

  /**
   * Annotation scale factor (`drawingUnits / paperUnits`) for this viewport.
   * `0` when unset.
   */
  get annotationScaleFactor() {
    return this._annotationScaleFactor
  }
  set annotationScaleFactor(value: number) {
    this._annotationScaleFactor = value > 0 ? value : 0
  }

  /**
   * Paper-space clip polygon (WCS XY) for a VPCLIP viewport. Empty when the
   * viewport is rectangular.
   */
  get clipBoundary() {
    return this._clipBoundary
  }
  set clipBoundary(value: Array<{ x: number; y: number }>) {
    this._clipBoundary = (value ?? []).map(point => ({
      x: point.x,
      y: point.y
    }))
  }

  /**
   * True when the viewport is turned off (`MVIEW Off` / status bit 131072).
   * Off viewports still draw their border; model content is hidden.
   */
  get viewportOff() {
    return this._viewportOff
  }
  set viewportOff(value: boolean) {
    this._viewportOff = !!value
  }

  /**
   * The center point of the viewport entity in WCS coordinates (within Paper Space).
   */
  get centerPoint() {
    return this._centerPoint
  }
  set centerPoint(value: AcGePoint3d) {
    this._centerPoint.copy(value)
  }

  /**
   * The height of the viewport entity's window in drawing units.
   */
  get height() {
    return this._height
  }
  set height(value: number) {
    this._height = value
  }

  /**
   * The width of the viewport entity's window in drawing units. This is the width in Paper Space
   * of the viewport itself, not the width of the Model Space view within the viewport.
   */
  get width() {
    return this._width
  }
  set width(value: number) {
    this._width = value
  }

  /**
   * The bounding box (in world coordinate system coordinates) of the viewport.
   */
  get box() {
    const box = new AcGeBox2d()
    box.setFromCenterAndSize(this.centerPoint, {
      x: this.width,
      y: this.height
    })
    return box
  }

  /**
   * The view center (in display coordinate system coordinates) of the view in the viewport.
   */
  get viewCenter() {
    return this._viewCenter
  }
  set viewCenter(value: AcGePoint3d) {
    this._viewCenter.copy(value)
  }

  /**
   * The view target in WCS coordinates (DXF group 17).
   *
   * Paper-space viewports store the model view center in DCS (`viewCenter`);
   * the WCS center is `viewTarget + rotate(viewCenter, viewTwistAngle)`.
   */
  get viewTarget() {
    return this._viewTarget
  }
  set viewTarget(value: AcGePoint3d) {
    this._viewTarget.copy(value)
  }

  /**
   * The view twist angle in radians (DXF group 51).
   */
  get viewTwistAngle() {
    return this._viewTwistAngle
  }
  set viewTwistAngle(value: number) {
    this._viewTwistAngle = value
  }

  /**
   * The height (in display coordinate system coordinates) of the Model Space view within the viewport.
   * Zooming the view out within the viewport increases this value and zooming in decreases this value.
   */
  get viewHeight() {
    return this._viewHeight
  }
  set viewHeight(value: number) {
    this._viewHeight = value
  }

  /**
   * The width (in display coordinate system coordinates) of the Model Space view within the viewport.
   * This is one computed property based on 'viewHeight' and viewport ratio of width and height.
   */
  get viewWidth() {
    return this.viewHeight * (this.width / this.height)
  }

  /**
   * The bounding box of the Model Space view shown through this viewport,
   * expressed in WCS coordinates.
   *
   * `viewCenter` is stored in DCS; AutoCAD maps it to WCS by rotating by
   * `viewTwistAngle` and translating by `viewTarget` (same rule as
   * `AcDbViewportTableRecord.modelViewBox` for the *ACTIVE VPORT).
   */
  get viewBox() {
    const wcsCenter = AcGiViewport.dcsCenterToWcs(
      this.viewCenter,
      this.viewTarget,
      this.viewTwistAngle
    )
    const box = new AcGeBox2d()
    box.setFromCenterAndSize(wcsCenter, {
      x: this.viewWidth,
      y: this.viewHeight
    })
    return box
  }

  /**
   * Maps a DCS view center to WCS using the viewport target and twist.
   */
  static dcsCenterToWcs(
    center: AcGePoint3d,
    target: AcGePoint3d,
    twistAngle: number
  ): AcGePoint3d {
    let wcsCenterX = center.x
    let wcsCenterY = center.y
    if (Number.isFinite(twistAngle) && twistAngle !== 0) {
      const cos = Math.cos(twistAngle)
      const sin = Math.sin(twistAngle)
      wcsCenterX = center.x * cos - center.y * sin
      wcsCenterY = center.x * sin + center.y * cos
    }
    if (
      target &&
      Number.isFinite(target.x) &&
      Number.isFinite(target.y)
    ) {
      wcsCenterX += target.x
      wcsCenterY += target.y
    }
    return new AcGePoint3d(wcsCenterX, wcsCenterY, 0)
  }

  /**
   * Clone this viewport
   * @returns Return the cloned instance of this viewport
   */
  clone() {
    const viewport = new AcGiViewport()
    viewport.id = this.id
    viewport.groupId = this.groupId
    viewport.number = this.number
    viewport.centerPoint.copy(this.centerPoint)
    viewport.height = this.height
    viewport.width = this.width
    viewport.viewCenter.copy(this.viewCenter)
    viewport.viewTarget.copy(this.viewTarget)
    viewport.viewTwistAngle = this.viewTwistAngle
    viewport.viewHeight = this.viewHeight
    viewport.frozenLayerIds = this.frozenLayerIds
    viewport.frozenLayers = this.frozenLayers
    viewport.annotationScaleName = this.annotationScaleName
    viewport.annotationScaleFactor = this.annotationScaleFactor
    viewport.clipBoundary = this.clipBoundary
    viewport.viewportOff = this.viewportOff
    return viewport
  }

  /**
   * Copy the property values of the passed viewport to this viewport.
   * @param viewport Input one viewport instance
   * @returns Return this viewport
   */
  copy(viewport: AcGiViewport) {
    this.id = viewport.id
    this.groupId = viewport.groupId
    this.number = viewport.number
    this.centerPoint.copy(viewport.centerPoint)
    this.height = viewport.height
    this.width = viewport.width
    this.viewCenter.copy(viewport.viewCenter)
    this.viewTarget.copy(viewport.viewTarget)
    this.viewTwistAngle = viewport.viewTwistAngle
    this.viewHeight = viewport.viewHeight
    this.frozenLayerIds = viewport.frozenLayerIds
    this.frozenLayers = viewport.frozenLayers
    this.annotationScaleName = viewport.annotationScaleName
    this.annotationScaleFactor = viewport.annotationScaleFactor
    this.clipBoundary = viewport.clipBoundary
    this.viewportOff = viewport.viewportOff
    return this
  }
}
