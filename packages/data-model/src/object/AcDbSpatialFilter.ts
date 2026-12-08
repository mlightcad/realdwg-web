import {
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePoint3d,
  AcGePoint3dLike
} from '@mlightcad/geometry-engine'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbFilter } from './AcDbFilter.js'

/**
 * Dictionary entry name for the spatial filter under {@link ACAD_FILTER_DICT}.
 * ObjectARX / DXF use the key `SPATIAL`.
 */
export const ACAD_SPATIAL_FILTER_KEY = 'SPATIAL'

/**
 * Extension-dictionary entry that owns the spatial-filter dictionary for an
 * XCLIP'd block reference. ObjectARX / DXF use the key `ACAD_FILTER`.
 */
export const ACAD_FILTER_DICT = 'ACAD_FILTER'

/**
 * Spatial filter object (`SPATIAL_FILTER` / `AcDbSpatialFilter`) used by
 * AutoCAD XCLIP on block references and xrefs.
 *
 * The filter is stored at:
 * `INSERT.extensionDictionary → ACAD_FILTER → SPATIAL`.
 *
 * Boundary vertices (DXF groups 10/20) are in the clip OCS. Two points define
 * a rectangle (lower-left / upper-right); three or more define a polygon.
 *
 * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-DXF/files/GUID-34F179D8-2030-47E4-8D49-F87B6538A05A.htm
 */
export class AcDbSpatialFilter extends AcDbFilter {
  /** Clip boundary vertices in OCS (DXF groups 10/20). */
  private _boundaryVertices: AcGePoint2d[] = []
  /** Normal to the plane containing the clip boundary (DXF group 210). */
  private _clipBoundaryNormal = new AcGePoint3d(0, 0, 1)
  /** Origin of the clip boundary's local coordinate system (DXF group 11). */
  private _clipBoundaryOrigin = new AcGePoint3d()
  /**
   * Whether clipping is enabled (DXF group 71).
   *
   * AutoCAD / ObjectARX use this flag for XCLIP ON/OFF: when false the
   * boundary is retained but clipping is not applied. Autodesk's DXF docs
   * label it "clip boundary display enabled"; frame visibility is further
   * gated by the XCLIPFRAME system variable at display time.
   */
  private _clipBoundaryDisplayEnabled = false
  /**
   * XCLIP Invert clip — when true, geometry *outside* the boundary is kept.
   * Not a standard DXF group; preserved in-memory for the viewer/renderer.
   */
  private _clipInverted = false
  /** Whether front clipping is enabled (DXF group 72). */
  private _frontClippingEnabled = false
  /** Front clipping plane distance, when enabled (DXF group 40). */
  private _frontClippingDistance = 0
  /** Whether back clipping is enabled (DXF group 73). */
  private _backClippingEnabled = false
  /** Back clipping plane distance, when enabled (DXF group 41). */
  private _backClippingDistance = 0
  /**
   * Inverse of the original block-reference transform at the time the clip
   * was created (first 12× group-40 matrix, 4×3 row-major).
   */
  private _originalInverseBlockXform = new AcGeMatrix3d()
  /**
   * Matrix that transforms points into the clip-boundary coordinate system
   * (second 12× group-40 matrix, 4×3 row-major). Its inverse maps clip-space
   * points toward WCS when composed with the block transform.
   */
  private _clipSpaceTransform = new AcGeMatrix3d()

  override indexClass(): string {
    return 'AcDbSpatialIndex'
  }

  get boundaryVertices(): readonly AcGePoint2d[] {
    return this._boundaryVertices
  }

  set boundaryVertices(value: readonly AcGePoint2d[]) {
    this._boundaryVertices = value.map(vertex => vertex.clone())
  }

  get clipBoundaryNormal() {
    return this._clipBoundaryNormal
  }

  set clipBoundaryNormal(value: AcGePoint3d) {
    this._clipBoundaryNormal.copy(value)
  }

  get clipBoundaryOrigin() {
    return this._clipBoundaryOrigin
  }

  set clipBoundaryOrigin(value: AcGePoint3d) {
    this._clipBoundaryOrigin.copy(value)
  }

  get clipBoundaryDisplayEnabled() {
    return this._clipBoundaryDisplayEnabled
  }

  set clipBoundaryDisplayEnabled(value: boolean) {
    this._clipBoundaryDisplayEnabled = value
  }

  /**
   * XCLIP Invert clip mode (keep outside the boundary).
   * In-memory only — not written to DXF yet.
   */
  get clipInverted() {
    return this._clipInverted
  }

  set clipInverted(value: boolean) {
    this._clipInverted = value
  }

  get frontClippingEnabled() {
    return this._frontClippingEnabled
  }

  set frontClippingEnabled(value: boolean) {
    this._frontClippingEnabled = value
  }

  get frontClippingDistance() {
    return this._frontClippingDistance
  }

  set frontClippingDistance(value: number) {
    this._frontClippingDistance = value
  }

  get backClippingEnabled() {
    return this._backClippingEnabled
  }

  set backClippingEnabled(value: boolean) {
    this._backClippingEnabled = value
  }

  get backClippingDistance() {
    return this._backClippingDistance
  }

  set backClippingDistance(value: number) {
    this._backClippingDistance = value
  }

  /**
   * Inverse of the original INSERT transform when the clip was defined
   * (ObjectARX `getOriginalInverseBlockXform`).
   */
  get originalInverseBlockXform() {
    return this._originalInverseBlockXform
  }

  set originalInverseBlockXform(value: AcGeMatrix3d) {
    this._originalInverseBlockXform.copy(value)
  }

  /**
   * Transform into clip-boundary coordinates (DXF second 4×3 matrix).
   */
  get clipSpaceTransform() {
    return this._clipSpaceTransform
  }

  set clipSpaceTransform(value: AcGeMatrix3d) {
    this._clipSpaceTransform.copy(value)
  }

  /**
   * Matrix that maps clip-space points toward WCS
   * (ObjectARX `getClipSpaceToWCSMatrix` ≈ inverse of {@link clipSpaceTransform}).
   */
  getClipSpaceToWcsMatrix(target = new AcGeMatrix3d()): AcGeMatrix3d {
    return target.copy(this._clipSpaceTransform).invert()
  }

  /**
   * Expands a 2-point rectangular definition to four corners; otherwise
   * returns a copy of the polygon vertices.
   */
  getClipBoundaryPolygon(): AcGePoint2d[] {
    const pts = this._boundaryVertices
    if (pts.length === 2) {
      const a = pts[0]
      const b = pts[1]
      return [
        new AcGePoint2d(a.x, a.y),
        new AcGePoint2d(b.x, a.y),
        new AcGePoint2d(b.x, b.y),
        new AcGePoint2d(a.x, b.y)
      ]
    }
    return pts.map(p => p.clone())
  }

  /**
   * Transforms clip-boundary vertices into the block-definition coordinate
   * system (same space as entity geometry before the INSERT
   * {@link AcGeMatrix3d|blockTransform} is applied):
   *
   * `local = originalInverse · clipSpaceToWCS · point`
   *
   * Multiply by the INSERT's current block transform (or the drawable's
   * `matrixWorld`) to reach WCS.
   */
  getBoundaryPointsInBlockSpace(target?: AcGePoint3d[]): AcGePoint3d[] {
    const clipToWcs = this.getClipSpaceToWcsMatrix()
    const finalMatrix = new AcGeMatrix3d()
      .multiplyMatrices(this._originalInverseBlockXform, clipToWcs)

    const polygon = this.getClipBoundaryPolygon()
    const out = target ?? []
    out.length = 0
    // Clip boundary vertices are 2D in clip OCS; Z is 0 on the clip plane.
    // Plane origin / elevation is carried by clipSpaceTransform (and origin
    // for DXF round-trip), not by lifting points to origin.z here.
    for (const pt of polygon) {
      const p = new AcGePoint3d(pt.x, pt.y, 0).applyMatrix4(finalMatrix)
      out.push(p)
    }
    return out
  }

  /**
   * Transforms clip-boundary vertices into WCS for the given current block
   * transform:
   *
   * `WCS = blockTransform · originalInverse · clipSpaceToWCS · point`
   */
  getBoundaryPointsInWcs(
    blockTransform: AcGeMatrix3d,
    target?: AcGePoint3d[]
  ): AcGePoint3d[] {
    const local = this.getBoundaryPointsInBlockSpace()
    const out = target ?? []
    out.length = 0
    for (const pt of local) {
      out.push(pt.clone().applyMatrix4(blockTransform))
    }
    return out
  }

  /**
   * Convenience WCS polyline (closed) for drawing the clip frame.
   */
  getBoundaryPolylineInWcs(blockTransform: AcGeMatrix3d): AcGePoint3dLike[] {
    const pts = this.getBoundaryPointsInWcs(blockTransform)
    if (pts.length === 0) return []
    const closed = pts.map(p => ({ x: p.x, y: p.y, z: p.z }))
    const first = closed[0]
    const last = closed[closed.length - 1]
    if (first.x !== last.x || first.y !== last.y || first.z !== last.z) {
      closed.push({ x: first.x, y: first.y, z: first.z })
    }
    return closed
  }

  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbSpatialFilter')
    filer.writeInt16(70, this._boundaryVertices.length)
    this._boundaryVertices.forEach(vertex => filer.writePoint2d(10, vertex))
    filer.writeVector3d(210, this._clipBoundaryNormal)
    filer.writePoint3d(11, this._clipBoundaryOrigin)
    filer.writeInt16(71, this._clipBoundaryDisplayEnabled ? 1 : 0)
    filer.writeInt16(72, this._frontClippingEnabled ? 1 : 0)
    if (this._frontClippingEnabled) {
      filer.writeDouble(40, this._frontClippingDistance)
    }
    filer.writeInt16(73, this._backClippingEnabled ? 1 : 0)
    if (this._backClippingEnabled) {
      filer.writeDouble(41, this._backClippingDistance)
    }
    writeMatrix4x3(filer, this._originalInverseBlockXform)
    writeMatrix4x3(filer, this._clipSpaceTransform)
    return this
  }

  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbSpatialFilter')

    this._boundaryVertices = []
    let pendingVertex: { x: number; y: number } | null = null
    let frontDistanceConsumed = false
    let matrixValues: number[] = []
    let matricesRead = 0

    const flushVertex = () => {
      if (pendingVertex) {
        this._boundaryVertices.push(
          new AcGePoint2d(pendingVertex.x, pendingVertex.y)
        )
        pendingVertex = null
      }
    }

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
        case 70:
          break
        case 10:
          flushVertex()
          pendingVertex = { x: n, y: 0 }
          break
        case 20:
          if (pendingVertex) pendingVertex.y = n
          break
        case 210:
          this._clipBoundaryNormal.x = n
          break
        case 220:
          this._clipBoundaryNormal.y = n
          break
        case 230:
          this._clipBoundaryNormal.z = n
          break
        case 11:
          this._clipBoundaryOrigin.x = n
          break
        case 21:
          this._clipBoundaryOrigin.y = n
          break
        case 31:
          this._clipBoundaryOrigin.z = n
          break
        case 71:
          this._clipBoundaryDisplayEnabled = n !== 0
          break
        case 72:
          this._frontClippingEnabled = n !== 0
          frontDistanceConsumed = false
          break
        case 73:
          this._backClippingEnabled = n !== 0
          break
        case 40:
          if (this._frontClippingEnabled && !frontDistanceConsumed) {
            this._frontClippingDistance = n
            frontDistanceConsumed = true
          } else {
            matrixValues.push(n)
            if (matrixValues.length === 12) {
              const matrix = matrixFrom4x3RowMajor(matrixValues)
              if (matricesRead === 0) {
                this._originalInverseBlockXform.copy(matrix)
              } else if (matricesRead === 1) {
                this._clipSpaceTransform.copy(matrix)
              }
              matricesRead++
              matrixValues = []
            }
          }
          break
        case 41:
          this._backClippingDistance = n
          break
        default:
          break
      }
    }

    flushVertex()
    return this
  }
}

/**
 * Builds an {@link AcGeMatrix3d} from a DXF/DWG 4×3 affine matrix stored as
 * 12 row-major values `[n11..n14, n21..n24, n31..n34]`.
 */
export function matrixFrom4x3RowMajor(
  values: readonly number[],
  target = new AcGeMatrix3d()
): AcGeMatrix3d {
  if (values.length < 12) return target.identity()
  return target.set(
    values[0],
    values[1],
    values[2],
    values[3],
    values[4],
    values[5],
    values[6],
    values[7],
    values[8],
    values[9],
    values[10],
    values[11],
    0,
    0,
    0,
    1
  )
}

/**
 * Writes a 4×3 affine matrix as twelve DXF group-40 doubles (row-major).
 */
function writeMatrix4x3(filer: AcDbDxfFiler, matrix: AcGeMatrix3d) {
  const e = matrix.elements
  // Column-major elements → row-major 3×4 affine rows.
  const values = [
    e[0],
    e[4],
    e[8],
    e[12],
    e[1],
    e[5],
    e[9],
    e[13],
    e[2],
    e[6],
    e[10],
    e[14]
  ]
  for (const value of values) {
    filer.writeDouble(40, value)
  }
}
