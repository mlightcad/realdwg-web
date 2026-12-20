import {
  AcGeBox3d,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGeVector3d
} from '@mlightcad/geometry-engine'
import {
  AcGiEntity,
  AcGiMTextAttachmentPoint,
  AcGiMTextData,
  AcGiRenderer,
  AcGiTextStyle
} from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type {
  AcDbCloneDependencies,
  AcDbIdMapping
} from '../base/AcDbIdMapping.js'
import { AcDbObjectId } from '../base/AcDbObject.js'
import { DEFAULT_TEXT_STYLE } from '../misc/AcDbConstants.js'
import { acdbDrawImageFrame } from '../misc/acdbDrawImageFrame.js'
import {
  acdbEscapePlainTextForMText,
  acdbEstimatePlainTextWidth
} from './AcDbTextExtentsHelpers.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'
import { acdbPoint3dProperties } from './AcDbEntityPropertyHelpers.js'

/**
 * Legacy AutoCAD point cloud entity (`POINTCLOUD` / `AcDbPointCloud`).
 *
 * Full `.pcg` point rendering is not supported in the browser. When the scan
 * file is missing (or cannot be loaded), AutoCAD draws the UCS-aligned
 * extents frame and the saved file path — this class mirrors that display so
 * drawings that reference unloaded point clouds still show a selectable frame.
 *
 * @example
 * ```typescript
 * const cloud = new AcDbPointCloud()
 * cloud.origin = new AcGePoint3d(0, 0, 0)
 * cloud.savedFilename = '.\\scan.pcg'
 * cloud.extentsMin = new AcGePoint3d(0, 0, 0)
 * cloud.extentsMax = new AcGePoint3d(10, 10, 5)
 * ```
 */
export class AcDbPointCloud extends AcDbEntity {
  /** The entity type name. */
  static override typeName: string = 'PointCloud'

  /**
   * DXF entity type name written for this object (`ACDBPOINTCLOUD`).
   */
  override get dxfTypeName() {
    return 'ACDBPOINTCLOUD'
  }

  /** Class version (DXF group 90). */
  private _classVersion = 2
  /** Insertion / origin point in WCS. */
  private _origin = new AcGePoint3d()
  /** Path to the point cloud file stored on the entity. */
  private _savedFilename = ''
  /** Minimum corner of the point cloud extents in UCS. */
  private _extentsMin = new AcGePoint3d()
  /** Maximum corner of the point cloud extents in UCS. */
  private _extentsMax = new AcGePoint3d()
  /** Origin of the entity UCS in WCS. */
  private _ucsOrigin = new AcGePoint3d()
  /** X axis of the entity UCS in WCS. */
  private _ucsXDirection = new AcGeVector3d(1, 0, 0)
  /** Y axis of the entity UCS in WCS. */
  private _ucsYDirection = new AcGeVector3d(0, 1, 0)
  /** Z axis of the entity UCS in WCS. */
  private _ucsZDirection = new AcGeVector3d(0, 0, 1)
  /** Object id of the associated point cloud definition. */
  private _pointCloudDefId: AcDbObjectId = ''
  /** Number of points in the scan (when known). */
  private _pointCount = 0

  /**
   * Class version (DXF group 90).
   */
  get classVersion() {
    return this._classVersion
  }
  set classVersion(value: number) {
    this._classVersion = value
  }

  /**
   * Insertion / origin point of the point cloud in WCS.
   */
  get origin() {
    return this._origin
  }
  set origin(value: AcGePoint3d) {
    this._origin.copy(value)
  }

  /**
   * Path stored on the entity (often relative, e.g. `.\\mustang.pcg`).
   *
   * Drawn as a label inside the extents frame when the scan cannot be loaded.
   */
  get savedFilename() {
    return this._savedFilename
  }
  set savedFilename(value: string) {
    this._savedFilename = value ?? ''
  }

  /**
   * Minimum corner of the point cloud extents in the entity UCS.
   */
  get extentsMin() {
    return this._extentsMin
  }
  set extentsMin(value: AcGePoint3d) {
    this._extentsMin.copy(value)
  }

  /**
   * Maximum corner of the point cloud extents in the entity UCS.
   */
  get extentsMax() {
    return this._extentsMax
  }
  set extentsMax(value: AcGePoint3d) {
    this._extentsMax.copy(value)
  }

  /**
   * Origin of the entity UCS expressed in WCS.
   */
  get ucsOrigin() {
    return this._ucsOrigin
  }
  set ucsOrigin(value: AcGePoint3d) {
    this._ucsOrigin.copy(value)
  }

  /**
   * X axis direction of the entity UCS in WCS.
   */
  get ucsXDirection() {
    return this._ucsXDirection
  }
  set ucsXDirection(value: AcGeVector3d) {
    this._ucsXDirection.copy(value)
  }

  /**
   * Y axis direction of the entity UCS in WCS.
   */
  get ucsYDirection() {
    return this._ucsYDirection
  }
  set ucsYDirection(value: AcGeVector3d) {
    this._ucsYDirection.copy(value)
  }

  /**
   * Z axis direction of the entity UCS in WCS.
   */
  get ucsZDirection() {
    return this._ucsZDirection
  }
  set ucsZDirection(value: AcGeVector3d) {
    this._ucsZDirection.copy(value)
  }

  /**
   * Object id of the associated point cloud definition object.
   */
  get pointCloudDefId() {
    return this._pointCloudDefId
  }
  set pointCloudDefId(value: AcDbObjectId) {
    this._pointCloudDefId = value
  }

  /**
   * Number of points in the scan (when known from the source file).
   */
  get pointCount() {
    return this._pointCount
  }
  set pointCount(value: number) {
    this._pointCount = value
  }

  /**
   * Returns the full property definition for this point cloud entity.
   */
  override get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [
        {
          groupName: 'geometry',
          properties: [
            ...acdbPoint3dProperties('origin', () => this.origin),
            {
              name: 'savedFilename',
              type: 'string',
              editable: false,
              accessor: {
                get: () => this.savedFilename
              }
            },
            {
              name: 'pointCount',
              type: 'int',
              editable: false,
              accessor: {
                get: () => this.pointCount
              }
            }
          ]
        }
      ]
    }
  }

  /**
   * @inheritdoc
   */
  get geometricExtents(): AcGeBox3d {
    const box = new AcGeBox3d()
    for (const p of this.boundaryCorners()) {
      box.expandByPoint(p)
    }
    return box
  }

  /**
   * Draws the UCS-aligned extents frame and, when present, the saved file path
   * as a centered label (fallback display when the scan cannot be loaded).
   *
   * @param renderer - The renderer to use for drawing.
   * @returns The rendered entity group, or a single child if only one is drawn.
   */
  subWorldDraw(renderer: AcGiRenderer) {
    const points = this.boundaryPath()
    const frame = acdbDrawImageFrame(renderer, points)
    const label = this.drawPathLabel(renderer, points)
    if (!label) {
      return frame
    }
    if (!frame) {
      return label
    }
    return renderer.group([frame, label])
  }

  /**
   * Closed UCS-aligned extents rectangle in WCS (mid-Z face).
   *
   * @returns Boundary vertices with the first point repeated at the end, or an
   * empty array when extents are invalid.
   */
  boundaryPath(): AcGePoint3d[] {
    const corners = this.boundaryCorners()
    if (corners.length === 0) {
      return []
    }
    return [...corners, corners[0].clone()]
  }

  private boundaryCorners(): AcGePoint3d[] {
    const min = this._extentsMin
    const max = this._extentsMax
    const hasExtents =
      Number.isFinite(min.x) &&
      Number.isFinite(min.y) &&
      Number.isFinite(min.z) &&
      Number.isFinite(max.x) &&
      Number.isFinite(max.y) &&
      Number.isFinite(max.z) &&
      (min.x !== max.x || min.y !== max.y || min.z !== max.z)

    if (!hasExtents) {
      return []
    }

    const z = (min.z + max.z) / 2
    const uv = [
      [min.x, min.y],
      [max.x, min.y],
      [max.x, max.y],
      [min.x, max.y]
    ] as const

    return uv.map(([u, v]) => this.ucsToWcs(u, v, z))
  }

  private ucsToWcs(u: number, v: number, w: number): AcGePoint3d {
    const o = this._ucsOrigin
    const x = this._ucsXDirection
    const y = this._ucsYDirection
    const z = this._ucsZDirection
    return new AcGePoint3d(
      o.x + u * x.x + v * y.x + w * z.x,
      o.y + u * x.y + v * y.y + w * z.y,
      o.z + u * x.z + v * y.z + w * z.z
    )
  }

  private drawPathLabel(
    renderer: AcGiRenderer,
    boundary: AcGePoint3d[]
  ): AcGiEntity | undefined {
    const label = this._savedFilename.trim()
    if (!label || boundary.length < 3) {
      return undefined
    }

    const center = this.boundaryCenter(boundary)
    const { width: boxWidth, height: boxHeight, rotation } =
      this.boundaryLocalSize(boundary)
    if (boxWidth <= 0 || boxHeight <= 0) {
      return undefined
    }

    const fitLabel = label.replace(/\\/g, '/')
    const textHeight = this.fitLabelTextHeight(fitLabel, boxWidth, boxHeight)
    if (textHeight <= 0) {
      return undefined
    }

    const mtextLabel = acdbEscapePlainTextForMText(label)
    const textWidth = acdbEstimatePlainTextWidth(fitLabel, textHeight)
    const mtextData: AcGiMTextData = {
      text: mtextLabel,
      height: textHeight,
      width: Math.max(textWidth, textHeight),
      position: center,
      rotation,
      attachmentPoint: AcGiMTextAttachmentPoint.MiddleCenter
    }

    try {
      return renderer.mtext(mtextData, this.resolveLabelTextStyle())
    } catch {
      return undefined
    }
  }

  private resolveLabelTextStyle(): AcGiTextStyle {
    const table = this.database.tables.textStyleTable
    const style =
      table.resolveAt(DEFAULT_TEXT_STYLE) ?? table.resolveAt('STANDARD')
    if (style) {
      return style.textStyle
    }
    return {
      name: DEFAULT_TEXT_STYLE,
      standardFlag: 0,
      fixedTextHeight: 0,
      widthFactor: 1,
      obliqueAngle: 0,
      textGenerationFlag: 0,
      lastHeight: 0,
      font: 'txt',
      bigFont: ''
    }
  }

  private fitLabelTextHeight(
    label: string,
    boxWidth: number,
    boxHeight: number
  ): number {
    const usableWidth = boxWidth * 0.85
    const usableHeight = boxHeight * 0.85
    if (usableWidth <= 0 || usableHeight <= 0 || !label) {
      return 0
    }
    let low = 0
    let high = usableHeight
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2
      const width = acdbEstimatePlainTextWidth(label, mid)
      if (width <= usableWidth && mid <= usableHeight) {
        low = mid
      } else {
        high = mid
      }
    }
    return low
  }

  private boundaryCenter(boundary: AcGePoint3d[]): AcGePoint3d {
    let count = boundary.length
    if (
      count > 1 &&
      boundary[0].x === boundary[count - 1].x &&
      boundary[0].y === boundary[count - 1].y
    ) {
      count -= 1
    }
    let sx = 0
    let sy = 0
    let sz = 0
    for (let i = 0; i < count; i++) {
      sx += boundary[i].x
      sy += boundary[i].y
      sz += boundary[i].z
    }
    return new AcGePoint3d(sx / count, sy / count, sz / count)
  }

  private boundaryLocalSize(boundary: AcGePoint3d[]): {
    width: number
    height: number
    rotation: number
  } {
    let count = boundary.length
    if (
      count > 1 &&
      boundary[0].x === boundary[count - 1].x &&
      boundary[0].y === boundary[count - 1].y
    ) {
      count -= 1
    }
    if (count < 2) {
      return { width: 0, height: 0, rotation: 0 }
    }

    const p0 = boundary[0]
    const p1 = boundary[1]
    const edgeX = p1.x - p0.x
    const edgeY = p1.y - p0.y
    const width = Math.hypot(edgeX, edgeY)
    const rotation = Math.atan2(edgeY, edgeX)
    if (width <= 0) {
      return { width: 0, height: 0, rotation: 0 }
    }

    const ux = edgeX / width
    const uy = edgeY / width
    let minV = 0
    let maxV = 0
    for (let i = 0; i < count; i++) {
      const dx = boundary[i].x - p0.x
      const dy = boundary[i].y - p0.y
      const v = dx * -uy + dy * ux
      minV = Math.min(minV, v)
      maxV = Math.max(maxV, v)
    }
    return {
      width,
      height: Math.max(maxV - minV, 0),
      rotation
    }
  }

  /**
   * Transforms the origin and UCS frame by the given matrix.
   * Extents remain in UCS; only the UCS frame moves.
   *
   * @param matrix - Transformation to apply.
   * @returns This entity (for chaining).
   */
  override transformBy(matrix: AcGeMatrix3d) {
    this._origin.applyMatrix4(matrix)
    this._ucsOrigin.applyMatrix4(matrix)
    this._ucsXDirection.transformDirection(matrix)
    this._ucsYDirection.transformDirection(matrix)
    this._ucsZDirection.transformDirection(matrix)
    // Extents stay in UCS; only the UCS frame moves.
    return this
  }

  /**
   * Adds the point cloud definition object this entity references.
   *
   * @param deps - Dependency collector.
   */
  override collectCloneDependencies(deps: AcDbCloneDependencies): void {
    super.collectCloneDependencies(deps)
    deps.addId(this._pointCloudDefId)
  }

  /**
   * Points a cloned entity at the point cloud definition in the destination database.
   *
   * @param idMap - Id mapping of the current clone operation.
   */
  override translateClonedReferences(idMap: AcDbIdMapping): void {
    super.translateClonedReferences(idMap)
    this._pointCloudDefId =
      idMap.translateReferenceId(this._pointCloudDefId) ?? ''
  }

  /**
   * Writes DXF fields for this object.
   *
   * @param filer - DXF output writer.
   * @returns The instance (for chaining).
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbPointCloud')
    filer.writeInt32(90, this._classVersion)
    filer.writePoint3d(10, this._origin)
    filer.writeString(1, this._savedFilename)
    filer.writePoint3d(11, this._extentsMin)
    filer.writePoint3d(12, this._extentsMax)
    filer.writePoint3d(13, this._ucsOrigin)
    filer.writePoint3d(210, {
      x: this._ucsXDirection.x,
      y: this._ucsXDirection.y,
      z: this._ucsXDirection.z
    })
    filer.writePoint3d(211, {
      x: this._ucsYDirection.x,
      y: this._ucsYDirection.y,
      z: this._ucsYDirection.z
    })
    filer.writePoint3d(212, {
      x: this._ucsZDirection.x,
      y: this._ucsZDirection.y,
      z: this._ucsZDirection.z
    })
    if (this._pointCloudDefId) {
      filer.writeObjectId(340, this._pointCloudDefId)
    }
    return this
  }

  /**
   * Reads DXF fields for this object.
   *
   * @param filer - DXF input reader.
   * @returns The instance (for chaining).
   */
  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbPointCloud')

    let ox = this._origin.x
    let oy = this._origin.y
    let oz = this._origin.z
    let minx = this._extentsMin.x
    let miny = this._extentsMin.y
    let minz = this._extentsMin.z
    let maxx = this._extentsMax.x
    let maxy = this._extentsMax.y
    let maxz = this._extentsMax.z
    let uox = this._ucsOrigin.x
    let uoy = this._ucsOrigin.y
    let uoz = this._ucsOrigin.z
    let hasUcsOrigin = false
    let xx = this._ucsXDirection.x
    let xy = this._ucsXDirection.y
    let xz = this._ucsXDirection.z
    let yx = this._ucsYDirection.x
    let yy = this._ucsYDirection.y
    let yz = this._ucsYDirection.z
    let zx = this._ucsZDirection.x
    let zy = this._ucsZDirection.y
    let zz = this._ucsZDirection.z

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)
      switch (code) {
        case 1:
          this._savedFilename = String(item.value ?? '')
          break
        case 10:
          ox = n
          break
        case 20:
          oy = n
          break
        case 30:
          oz = n
          break
        case 11:
          minx = n
          break
        case 21:
          miny = n
          break
        case 31:
          minz = n
          break
        case 12:
          maxx = n
          break
        case 22:
          maxy = n
          break
        case 32:
          maxz = n
          break
        case 13:
          uox = n
          hasUcsOrigin = true
          break
        case 23:
          uoy = n
          hasUcsOrigin = true
          break
        case 33:
          uoz = n
          hasUcsOrigin = true
          break
        case 90:
          this._classVersion = n
          break
        case 210:
          xx = n
          break
        case 220:
          xy = n
          break
        case 230:
          xz = n
          break
        case 211:
          yx = n
          break
        case 221:
          yy = n
          break
        case 231:
          yz = n
          break
        case 212:
          zx = n
          break
        case 222:
          zy = n
          break
        case 232:
          zz = n
          break
        case 340:
          this._pointCloudDefId = String(item.value ?? '')
          break
        default:
          break
      }
    }

    this._origin.set(ox, oy, oz)
    this._extentsMin.set(minx, miny, minz)
    this._extentsMax.set(maxx, maxy, maxz)
    // Match DWG converters: when UCS origin groups are absent, use insertion point.
    if (hasUcsOrigin) {
      this._ucsOrigin.set(uox, uoy, uoz)
    } else {
      this._ucsOrigin.set(ox, oy, oz)
    }
    this._ucsXDirection.set(xx, xy, xz)
    this._ucsYDirection.set(yx, yy, yz)
    this._ucsZDirection.set(zx, zy, zz)
    return this
  }
}
