import {
  AcGeBox3d,
  AcGeIntersectPrimitive,
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGePolyline2d,
  AcGePolyline2dVertex,
  acgeTransformOcsPointToWcs,
  acgeTransformWcsPointToOcs,
  AcGeVector3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import { AcGiRenderer } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { acdbDrawTessellateOptions } from '../misc/AcDbDrawTessellate.js'
import { AcDbOsnapMode } from '../misc/AcDbOsnapMode.js'
import { AcDbCurve } from './AcDbCurve.js'
import {
  AcDbCurvePathOps,
  type AcDbCurvePathVertex,
  acdbDetachSplitPiece
} from './AcDbCurveParamHelpers.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'
import {
  acdbCreateProperty,
  acdbEnumOptions,
  acdbPointArrayProperty,
  acdbVector3dProperties
} from './AcDbEntityPropertyHelpers.js'
import { acdbExplodeBulgePath } from './AcDbExplodeHelpers.js'
import {
  acdbForEachGripIndex,
  acdbMovePolyline2dVertexAt,
  acdbMoveStretchPointsViaGrips
} from './AcDbGripHelpers.js'
import { acdbIntersectPrimitivesFromPolyline2d } from './AcDbIntersectHelpers.js'
import {
  acdbCollectPolyline2dSegmentOsnapPoints,
  acdbPickNearestOsnapPoint
} from './AcDbOsnapHelpers.js'
import { AcDbPolyline } from './AcDbPolyline.js'
import { acdbIsMirroring, acdbTransformNormal } from './AcDbTransformHelpers.js'

/**
 * Represents the curve/spline-fit type for one 2d polyline.
 */
export enum AcDbPoly2dType {
  /**
   * A standard polyline with no curve/spline fitting.
   */
  SimplePoly,
  /**
   * A polyline that has been curve fit.
   */
  FitCurvePoly,
  /**
   * A spline-fit polyline that has a Quadratic B-spline path.
   */
  QuadSplinePoly,
  /**
   * A spline-fit polyline that has a Cubic B-spline path.
   */
  CubicSplinePoly
}

/**
 * Represents a 2d polyline entity in AutoCAD. This is the older class used to
 * represent 2D polylines in the legacy (DXF/DWG R12 and before) format.
 *
 * Characteristics
 * - Represents 2D polyline entities, typically planar (all vertices lie in a single plane).
 * - Each vertex is an instance of AcDb2dVertex.
 * - Supports bulge values (for arcs between vertices).
 * - Can represent fit curves or spline-fit polylines (via the polyline type flag).
 * - Each vertex can have flags like curve-fit vertex, spline vertex, etc.
 * - Geometry is stored as a linked list of vertex entities (not a single compact structure).
 *
 * Typical use case
 * - Used mainly for backward compatibility and import/export of old drawings.
 */
export class AcDb2dPolyline extends AcDbCurve {
  /** The entity type name */
  static override typeName: string = '2dPolyline'

  override get dxfTypeName() {
    return 'POLYLINE'
  }

  /** The curve/spline-fit type for this 2d polyline */
  private _polyType: AcDbPoly2dType
  /** The elevation (Z-coordinate) of the polyline plane */
  private _elevation: number
  /** Extrusion direction / plane normal (DXF group 210). */
  private _normal = new AcGeVector3d(0, 0, 1)
  /** The underlying geometric polyline object */
  private _geo: AcGePolyline2d<AcGePolyline2dVertex>

  /**
   * Creates a new empty 2d polyline entity.
   */
  constructor(
    type: AcDbPoly2dType,
    vertices: AcGePoint3dLike[],
    elevation = 0,
    closed = false,
    _startWidth = 0,
    _endWidth = 0,
    bulges: number[] | null = null
  ) {
    super()
    this._polyType = type
    this._elevation = elevation
    const hasBulge = bulges && bulges?.length === vertices.length
    const polylineVertices = vertices.map((vertex, index) => {
      return {
        x: vertex.x,
        y: vertex.y,
        bulge: hasBulge ? bulges[index] : undefined
      }
    })
    this._geo = new AcGePolyline2d(polylineVertices, closed)
  }

  /**
   * Gets the curve/spline-fit type for this 2d polyline.
   *
   * @returns The curve/spline-fit type for this 2d polyline.
   */
  get polyType(): AcDbPoly2dType {
    return this._polyType
  }

  /**
   * Sets the curve/spline-fit type for this 2d polyline.
   *
   * @param value - The curve/spline-fit type for this 2d polyline.
   */
  set polyType(value: AcDbPoly2dType) {
    this._polyType = value
  }

  /**
   * Gets the elevation of this polyline.
   *
   * The elevation is the distance of the polyline's plane from the WCS origin
   * along the Z-axis.
   *
   * @returns The elevation value
   *
   * @example
   * ```typescript
   * const elevation = polyline.elevation;
   * console.log(`Polyline elevation: ${elevation}`);
   * ```
   */
  get elevation(): number {
    return this._elevation
  }

  /**
   * Sets the elevation of this polyline.
   *
   * @param value - The new elevation value
   *
   * @example
   * ```typescript
   * polyline.elevation = 10;
   * ```
   */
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
   * Gets whether this polyline is closed.
   *
   * A closed polyline has a segment drawn from the last vertex to the first vertex,
   * forming a complete loop.
   *
   * @returns True if the polyline is closed, false otherwise
   *
   * @example
   * ```typescript
   * const isClosed = polyline.closed;
   * console.log(`Polyline is closed: ${isClosed}`);
   * ```
   */
  get closed(): boolean {
    return this._geo.closed
  }

  /** @inheritdoc */
  get area(): number {
    return this._geo.area
  }

  /**
   * Sets whether this polyline is closed.
   *
   * @param value - True to close the polyline, false to open it
   *
   * @example
   * ```typescript
   * polyline.closed = true; // Close the polyline
   * ```
   */
  set closed(value: boolean) {
    this._geo.closed = value
  }

  get numberOfVertices() {
    return this._geo.numberOfVertices
  }

  getPointAt(index: number) {
    return this._geo.getPointAt(index)
  }

  /**
   * Gets the bulge value of the vertex at the specified index.
   *
   * @param index - The index of the vertex
   * @returns The bulge value of the vertex
   */
  getBulgeAt(index: number): number {
    const vertex = this._geo.vertices[index]
    return vertex?.bulge || 0
  }

  /**
   * Explodes this polyline into one {@link AcDbLine} or {@link AcDbArc} per
   * segment, like AutoCAD EXPLODE.
   *
   * Curve-fit and spline-fit polylines are exploded along their stored
   * vertices, which is the path that is drawn. The generated entities keep the
   * elevation, normal and general properties of the polyline; segment widths
   * are discarded, as in AutoCAD.
   */
  protected override subExplode() {
    return acdbExplodeBulgePath(this._geo.vertices, {
      closed: this.closed,
      elevation: this._elevation,
      normal: this._normal
    }).map(curve => curve.setPropertiesFrom(this))
  }

  /**
   * Gets the geometric extents (bounding box) of this polyline.
   *
   * @returns The bounding box that encompasses the entire polyline
   *
   * @example
   * ```typescript
   * const extents = polyline.geometricExtents;
   * console.log(`Polyline bounds: ${extents.minPoint} to ${extents.maxPoint}`);
   * ```
   */
  get geometricExtents(): AcGeBox3d {
    const box = this._geo.box
    // Empty OCS box uses ±Infinity; transforming those through the OCS matrix
    // yields NaN and can poison spatial indexes downstream.
    if (box.isEmpty()) {
      return new AcGeBox3d()
    }
    return new AcGeBox3d().setFromPoints([
      this.ocsPointToWcs(box.min.x, box.min.y),
      this.ocsPointToWcs(box.max.x, box.min.y),
      this.ocsPointToWcs(box.max.x, box.max.y),
      this.ocsPointToWcs(box.min.x, box.max.y)
    ])
  }

  /**
   * Maps an OCS polyline point (plus elevation) into WCS using {@link normal}.
   */
  private ocsPointToWcs(x: number, y: number): AcGePoint3d {
    return acgeTransformOcsPointToWcs(
      { x, y, z: this._elevation },
      this._normal
    )
  }

  /** @inheritdoc */
  override subGetIntersectCurves(): AcGeIntersectPrimitive[] {
    return acdbIntersectPrimitivesFromPolyline2d(
      this._geo.vertices,
      this.closed,
      this._elevation,
      this._normal
    )
  }

  /**
   * Gets the grip points for this polyline.
   *
   * Grip points are control points that can be used to modify the polyline.
   * For a polyline, the grip points are all the vertices.
   *
   * @returns Array of grip points (all vertices)
   */
  subGetGripPoints() {
    const gripPoints = new Array<AcGePoint3d>()
    for (let i = 0; i < this._geo.numberOfVertices; ++i) {
      const temp = this._geo.getPointAt(i)
      gripPoints.push(this.ocsPointToWcs(temp.x, temp.y))
    }
    return gripPoints
  }

  /** @inheritdoc */
  subMoveGripPointsAt(indices: number[], offset: AcGeVector3dLike) {
    // Grips are exposed in WCS; 2D vertices are stored in OCS.
    const ocsOffset = acgeTransformWcsPointToOcs(offset, this._normal)
    acdbForEachGripIndex(indices, index => {
      acdbMovePolyline2dVertexAt(this._geo.vertices, index, ocsOffset)
    })
    return this
  }
  /**
   * Local stretch: move selected stretch points via grip editing.
   */
  override subMoveStretchPointsAt(indices: number[], offset: AcGeVector3dLike) {
    return acdbMoveStretchPointsViaGrips(this, indices, offset)
  }

  /**
   * Gets the object snap points for this polyline.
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
    pickPoint: AcGePoint3dLike,
    _lastPoint: AcGePoint3dLike,
    snapPoints: AcGePoint3dLike[]
  ) {
    const geo = this._geo
    const elevation = this._elevation
    const vertexCount = geo.numberOfVertices
    if (vertexCount === 0) return

    switch (osnapMode) {
      case AcDbOsnapMode.EndPoint:
        for (let index = 0; index < vertexCount; index++) {
          const vertex = geo.getPointAt(index)
          snapPoints.push(this.ocsPointToWcs(vertex.x, vertex.y))
        }
        break
      case AcDbOsnapMode.MidPoint:
      case AcDbOsnapMode.Nearest:
      case AcDbOsnapMode.Perpendicular:
      case AcDbOsnapMode.Tangent: {
        const segmentCount = this.closed ? vertexCount : vertexCount - 1
        const candidates: AcGePoint3d[] = []
        const ocsPickPoint = acgeTransformWcsPointToOcs(pickPoint, this._normal)
        for (let index = 0; index < segmentCount; index++) {
          const segmentSnaps: AcGePoint3d[] = []
          acdbCollectPolyline2dSegmentOsnapPoints(
            geo.getPointAt(index),
            geo.getPointAt((index + 1) % vertexCount),
            geo.vertices[index]?.bulge,
            elevation,
            osnapMode,
            ocsPickPoint,
            segmentSnaps
          )
          for (const snap of segmentSnaps) {
            candidates.push(this.ocsPointToWcs(snap.x, snap.y))
          }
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
  }

  /**
   * Transforms this legacy 2D polyline by the specified matrix.
   */
  transformBy(matrix: AcGeMatrix3d) {
    const flipBulge = acdbIsMirroring(matrix)
    const normal = acdbTransformNormal(this._normal, matrix)
    const wcsToOcs = new AcGeMatrix3d()
      .setFromExtrusionDirection(normal)
      .invert()
    // Vertices are OCS points: map them to WCS, transform, and express them
    // in the OCS of the transformed normal.
    const toNewOcs = (x: number, y: number) =>
      this.ocsPointToWcs(x, y).applyMatrix4(matrix).applyMatrix4(wcsToOcs)
    let elevation = toNewOcs(0, 0).z

    this._geo.vertices.forEach(vertex => {
      const transformedPoint = toNewOcs(vertex.x, vertex.y)
      vertex.x = transformedPoint.x
      vertex.y = transformedPoint.y
      elevation = transformedPoint.z
      if (flipBulge && vertex.bulge != null) {
        vertex.bulge = -vertex.bulge
      }
    })

    this._elevation = elevation
    this._normal.copy(normal)
    ;(
      this._geo as AcGePolyline2d<AcGePolyline2dVertex> & {
        _boundingBoxNeedsUpdate: boolean
      }
    )._boundingBoxNeedsUpdate = true
    return this
  }

  /**
   * Returns the full property definition for this polyline entity, including
   * general group and geometry group.
   *
   * The geometry group exposes properties via {@link AcDbPropertyAccessor} so
   * the property palette can update the polyline in real-time.
   *
   * Each property is an {@link AcDbEntityRuntimeProperty}.
   */
  get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [
        this.getGeneralProperties(),
        {
          groupName: 'geometry',
          properties: [
            acdbPointArrayProperty(
              'vertices',
              2,
              () => this._geo.vertices,
              items => {
                if (items.length !== this._geo.numberOfVertices) return
                const current = this._geo.vertices
                this._geo.reset(false)
                items.forEach((item, index) =>
                  this._geo.addVertexAt(index, {
                    ...current[index],
                    x: item.x,
                    y: item.y,
                    bulge: item.bulge || undefined
                  })
                )
              },
              ['bulge']
            ),
            acdbCreateProperty(
              'elevation',
              'float',
              () => this.elevation,
              (value: number) => {
                this.elevation = value
              }
            ),
            acdbCreateProperty('length', 'float', () => this._geo.length),
            acdbCreateProperty('area', 'float', () => this.area),
            // Switching the fit type would need the fit/spline vertices to be
            // regenerated, so the type is informational only.
            acdbCreateProperty<AcDbPoly2dType>(
              'polyType',
              'enum',
              () => this.polyType,
              undefined,
              acdbEnumOptions(AcDbPoly2dType)
            ),
            ...acdbVector3dProperties('normal', () => this.normal),
            acdbCreateProperty(
              'numberOfVertices',
              'int',
              () => this.numberOfVertices
            )
          ]
        },
        {
          groupName: 'others',
          properties: [
            acdbCreateProperty(
              'closed',
              'boolean',
              () => this.closed,
              (value: boolean) => {
                this.closed = value
              }
            )
          ]
        }
      ]
    }
  }

  /**
   * This 2d polyline always draws as a single `lineStrip` primitive.
   *
   * @internal
   */
  override get directBatchPrimitive() {
    return 'lineStrip' as const
  }

  /**
   * Draws this polyline using the specified renderer.
   *
   * @param renderer - The renderer to use for drawing
   * @returns The rendered polyline entity, or undefined if drawing failed
   */
  subWorldDraw(renderer: AcGiRenderer) {
    const points: AcGePoint3d[] = []
    const tmp = this._geo.tessellate(acdbDrawTessellateOptions(renderer))
    tmp.forEach(point => points.push(this.ocsPointToWcs(point.x, point.y)))
    return renderer.lines(points)
  }

  /**
   * Writes the DXF record for the polyline, plus legacy VERTEX/SEQEND records.
   *
   * The extra records are required by the classic POLYLINE entity format.
   *
   * @param filer - DXF output writer.
   * @param allXdata - When true, emits all XData attached to this entity.
   * @returns The entity instance (for chaining).
   */
  /**
   * Writes this object to the DXF output.
   *
   * @param filer - DXF output writer.
   * @param allXdata - When true, emits all XData attached to this object.
   * @returns The instance (for chaining).
   */
  override dxfOut(filer: AcDbDxfFiler, allXdata = false) {
    super.dxfOut(filer, allXdata)
    for (let i = 0; i < this.numberOfVertices; ++i) {
      filer.writeStart('VERTEX')
      filer.writeHandle(5, this.database.generateHandle())
      filer.writeObjectId(330, this.objectId)
      filer.writeSubclassMarker('AcDbEntity')
      filer.writeSubclassMarker('AcDbVertex')
      filer.writeSubclassMarker('AcDb2dVertex')
      filer.writePoint3d(10, {
        x: this.getPointAt(i).x,
        y: this.getPointAt(i).y,
        z: this.elevation
      })
      filer.writeDouble(42, this.getBulgeAt(i))
      filer.writeInt16(70, 0)
    }
    filer.writeStart('SEQEND')
    filer.writeHandle(5, this.database.generateHandle())
    filer.writeObjectId(330, this.objectId)
    filer.writeSubclassMarker('AcDbEntity')
    return this
  }

  /**
   * Writes the POLYLINE entity fields (header) for a 2D polyline.
   *
   * @param filer - DXF output writer.
   * @returns The entity instance (for chaining).
   */
  /**
   * Writes DXF fields for this object.
   *
   * @param filer - DXF output writer.
   * @returns The instance (for chaining).
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDb2dPolyline')
    let flag = this.closed ? 1 : 0
    if (this.polyType === AcDbPoly2dType.FitCurvePoly) flag |= 2
    if (this.polyType === AcDbPoly2dType.QuadSplinePoly) flag |= 4
    if (this.polyType === AcDbPoly2dType.CubicSplinePoly) flag |= 8
    filer.writeInt16(66, this.numberOfVertices > 0 ? 1 : 0)
    filer.writeInt16(70, flag)
    // Legacy POLYLINE stores elevation at group code 30 with dummy 10/20 values.
    filer.writeDouble(10, 0)
    filer.writeDouble(20, 0)
    filer.writeDouble(30, this.elevation)
    filer.writeVector3d(210, this.normal)
    return this
  }

  /**
   * {@inheritDoc AcDbCurve.getOffsetCurves}
   *
   * Offsets the legacy 2D polyline in its OCS and returns a single
   * {@link AcDbPolyline} with the same elevation and normal.
   */
  override getOffsetCurves(offsetDist: number): AcDbCurve[] {
    const curve = this.createOffsetCurve(offsetDist)
    return curve ? [curve] : []
  }

  /**
   * {@inheritDoc AcDbCurve.getOffsetSideAtPoint}
   *
   * Projects the entity to a sampled 2D path and delegates the side test to a
   * temporary {@link AcDbPolyline}.
   */
  override getOffsetSideAtPoint(point: AcGePoint3dLike): 1 | -1 {
    const path = this.collectPath2d()
    if (path.length < 2) return 1
    return AcDbPolyline.from2dPoints(path, this.closed).getOffsetSideAtPoint(
      acgeTransformWcsPointToOcs(point, this._normal)
    )
  }

  /**
   * Builds the offset result as a lightweight {@link AcDbPolyline}.
   *
   * @param offsetDist - Signed offset distance in drawing units
   * @returns Offset polyline, or `null` when the sampled path is too short or offset fails
   */
  private createOffsetCurve(offsetDist: number): AcDbCurve | null {
    const results = this._geo.offset(offsetDist)
    if (results.length === 0) return null
    const curve = AcDbPolyline.fromGePolyline(results[0])
    curve.elevation = this._elevation
    curve.normal = this._normal
    return curve
  }

  /**
   * Samples the underlying {@link AcGePolyline2d} into a dense 2D path for offsetting.
   *
   * Sample count scales with vertex count so curved or fitted segments are represented
   * adequately in the planar approximation.
   *
   * @returns XY points along the polyline geometry
   */
  private collectPath2d(): AcGePoint2d[] {
    const sampleCount = Math.max(32, this.numberOfVertices * 4)
    return this._geo.getPoints(sampleCount)
  }

  /** Parameter / split / extend helper over the OCS vertex path. */
  private pathOps(): AcDbCurvePathOps {
    const normal = this._normal
    const elevation = this._elevation
    return new AcDbCurvePathOps(
      this._geo.vertices.map(v => ({ x: v.x, y: v.y, z: 0, bulge: v.bulge })),
      this.closed,
      {
        toPath: point => {
          const ocs = acgeTransformWcsPointToOcs(point, normal)
          return { x: ocs.x, y: ocs.y, z: ocs.z - elevation }
        },
        fromPath: point =>
          acgeTransformOcsPointToWcs(
            { x: point.x, y: point.y, z: elevation + (point.z ?? 0) },
            normal
          )
      },
      elevation
    )
  }

  /**
   * Replaces the vertex list, keeping extra per-vertex data from the
   * matching `source` vertex when given.
   */
  private setPathVertices(
    vertices: readonly AcDbCurvePathVertex[],
    closed: boolean,
    source?: readonly AcGePolyline2dVertex[]
  ) {
    const next: AcGePolyline2dVertex[] = vertices.map((v, i) => ({
      ...(source?.[i] ?? {}),
      x: v.x,
      y: v.y,
      bulge: v.bulge ?? 0
    }))
    this._geo = new AcGePolyline2d(next, closed)
  }

  /**
   * Start parameter (`0`). The parameter is `vertexIndex + fraction` along
   * the stored (drawn) vertex path, like `AcDbPolyline`.
   */
  override get startParam(): number {
    return 0
  }

  /** End parameter: the number of segments (closing segment included). */
  override get endParam(): number {
    return this.pathOps().endParam
  }

  /**
   * Returns the parameter of a point on the polyline. For open polylines a
   * point on the natural extension of the first or last segment is accepted
   * as well.
   */
  override getParamAtPoint(point: AcGePoint3dLike): number | undefined {
    return this.pathOps().paramAtPoint(point)
  }

  /** @inheritdoc */
  override getPointAtParam(param: number): AcGePoint3d | undefined {
    return this.pathOps().pointAtParam(param)
  }

  /** @inheritdoc */
  override getClosestPointTo(
    point: AcGePoint3dLike,
    extend = false
  ): AcGePoint3d | undefined {
    if (this.numberOfVertices === 0) return undefined
    return this.pathOps().closestPoint(point, extend)
  }

  /** @inheritdoc */
  override getDistAtParam(param: number): number | undefined {
    return this.pathOps().distAtParam(param)
  }

  /**
   * Splits into {@link AcDb2dPolyline} pieces (same poly type, elevation and
   * normal). Bulges of partial arc segments are recomputed.
   */
  override getSplitCurves(params: readonly number[]): AcDbCurve[] {
    return this.pathOps().split(params, vertices => {
      const piece = acdbDetachSplitPiece(this.clone())
      piece.setPathVertices(vertices, false)
      return piece
    })
  }

  /**
   * Extends the first or last segment of an open polyline (see
   * `AcDbPolyline.extend`).
   */
  override extend(newParam: number): boolean {
    if (this.closed) return false
    const vertices = this.pathOps().extendedVertices(newParam)
    if (!vertices) return false
    this.setPathVertices(vertices, false, this._geo.vertices)
    return true
  }

  /** @inheritdoc */
  override extendToPoint(
    extendStart: boolean,
    toPoint: AcGePoint3dLike
  ): boolean {
    if (this.closed) return false
    const param = this.pathOps().extensionParam(extendStart, toPoint)
    return param === undefined ? false : this.extend(param)
  }
}
