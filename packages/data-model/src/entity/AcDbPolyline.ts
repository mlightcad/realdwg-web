import {
  AcGeArea2d,
  AcGeBox3d,
  AcGeCircArc2d,
  AcGeIntersectPrimitive,
  AcGeMatrix3d,
  acgeOffsetVertexPath,
  AcGePoint2d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGePolyline2d,
  AcGePolyline2dVertex,
  type AcGeTessellateOptions,
  AcGeTol,
  acgeTransformOcsPointToWcs,
  acgeTransformWcsPointToOcs,
  AcGeVector3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import { AcGiRenderer } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbSystemVariables } from '../database/AcDbSystemVariables.js'
import { AcDbSysVarManager } from '../database/AcDbSysVarManager.js'
import { acdbDrawTessellateOptions } from '../misc/AcDbDrawTessellate.js'
import { AcDbOsnapMode } from '../misc/AcDbOsnapMode.js'
import { AcDbCurve } from './AcDbCurve.js'
import {
  AcDbCurvePathOps,
  type AcDbCurvePathVertex,
  acdbDetachSplitPiece
} from './AcDbCurveParamHelpers.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'
import {
  acdbCreateProperty,
  type AcDbPointArrayItem,
  acdbPointArrayProperty,
  acdbVector3dProperties
} from './AcDbEntityPropertyHelpers.js'
import { acdbExplodeBulgePath } from './AcDbExplodeHelpers.js'
import {
  acdbForEachGripIndex,
  acdbMovePolyline2dVertexAt
} from './AcDbGripHelpers.js'
import { acdbIntersectPrimitivesFromPolyline2d } from './AcDbIntersectHelpers.js'
import { acdbJoinToPolyline } from './AcDbJoinHelpers.js'
import {
  acdbCollectPolyline2dSegmentOsnapPoints,
  acdbPickNearestOsnapPoint
} from './AcDbOsnapHelpers.js'
import {
  acdbIsMirroring,
  acdbScaleAlongNormal,
  acdbTransformNormal,
  acdbUniformScaleFactor
} from './AcDbTransformHelpers.js'

/** Reused across dxfIn to avoid per-vertex temporaries (parse is sequential). */
const _dxfInVertex = /*@__PURE__*/ new AcGePoint2d()

/**
 * Represents one vertex of a polyline entity in AutoCAD.
 *
 * A polyline vertex extends the basic vertex with additional properties
 * for width control and bulge (arc segments).
 */
interface AcDbPolylineVertex extends AcGePolyline2dVertex {
  /** The starting width at this vertex */
  startWidth?: number
  /** The ending width at this vertex */
  endWidth?: number
  /** Vertex identifier (DXF group 91) */
  identifier?: number
}

/**
 * Represents a polyline entity in AutoCAD.
 *
 * A polyline is a complex geometric object composed of connected line segments
 * and/or arc segments. Polylines can have:
 * - Straight line segments
 * - Bulge (arc segments) between vertices
 * - Constant and variable width
 * - Thickness
 * - Multiple vertices
 *
 * Polylines are commonly used for creating complex shapes, paths, and boundaries
 * in drawings.
 *
 * @example
 * ```typescript
 * // Create a polyline
 * const polyline = new AcDbPolyline();
 *
 * // Add vertices to create a rectangle
 * polyline.addVertexAt(0, new AcGePoint2d(0, 0));
 * polyline.addVertexAt(1, new AcGePoint2d(10, 0));
 * polyline.addVertexAt(2, new AcGePoint2d(10, 5));
 * polyline.addVertexAt(3, new AcGePoint2d(0, 5));
 * polyline.closed = true; // Close the polyline
 *
 * // Access polyline properties
 * console.log(`Number of vertices: ${polyline.numberOfVertices}`);
 * console.log(`Is closed: ${polyline.closed}`);
 * ```
 */
export class AcDbPolyline extends AcDbCurve {
  /** The entity type name */
  static override typeName: string = 'Polyline'

  override get dxfTypeName() {
    return 'LWPOLYLINE'
  }

  /** The elevation (Z-coordinate) of the polyline plane */
  private _elevation: number
  /** Thickness along the normal (DXF group 39) */
  private _thickness = 0
  /** Extrusion / plane normal (DXF group 210) */
  private _normal = new AcGeVector3d(0, 0, 1)
  /** The underlying geometric polyline object */
  private _geo: AcGePolyline2d<AcDbPolylineVertex>

  /**
   * Creates a new empty polyline entity.
   *
   * This constructor initializes an empty polyline with no vertices.
   * Vertices can be added using the addVertexAt method.
   *
   * @example
   * ```typescript
   * const polyline = new AcDbPolyline();
   * // Add vertices as needed
   * polyline.addVertexAt(0, new AcGePoint2d(0, 0));
   * ```
   */
  constructor() {
    super()
    this._elevation = 0
    this._geo = new AcGePolyline2d()
  }

  /**
   * Gets the number of vertices in this polyline.
   *
   * @returns The number of vertices
   *
   * @example
   * ```typescript
   * const vertexCount = polyline.numberOfVertices;
   * console.log(`Polyline has ${vertexCount} vertices`);
   * ```
   */
  get numberOfVertices(): number {
    return this._geo.numberOfVertices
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
   * Thickness along the entity normal (DXF group 39).
   */
  get thickness() {
    return this._thickness
  }
  set thickness(value: number) {
    this._thickness = value
  }

  /**
   * Extrusion direction / plane normal (DXF group 210).
   */
  get normal(): AcGeVector3d {
    return this._normal
  }
  set normal(value: AcGeVector3dLike) {
    this._normal.copy(value)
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

  /**
   * Adds a vertex to this polyline at the specified index.
   *
   * This method inserts a vertex at the specified position. If the index is 0,
   * the vertex becomes the first vertex. If the index equals the number of vertices,
   * the vertex becomes the last vertex. Otherwise, the vertex is inserted before
   * the specified index.
   *
   * @param index - The index (0-based) before which to insert the vertex
   * @param pt - The vertex location point
   * @param bulge - The bulge value for the vertex (0 for straight line, >0 for arc)
   * @param startWidth - The starting width for the vertex (-1 for default)
   * @param endWidth - The ending width for the vertex (-1 for default)
   *
   * @example
   * ```typescript
   * // Add a straight line vertex
   * polyline.addVertexAt(0, new AcGePoint2d(0, 0));
   *
   * // Add a vertex with arc bulge
   * polyline.addVertexAt(1, new AcGePoint2d(5, 0), 0.5);
   *
   * // Add a vertex with custom width
   * polyline.addVertexAt(2, new AcGePoint2d(10, 0), 0, 2, 1);
   * ```
   */
  addVertexAt(
    index: number,
    pt: AcGePoint2d,
    bulge: number = 0,
    startWidth: number = -1,
    endWidth: number = -1
  ) {
    const newStartWidth = startWidth < 0 ? undefined : startWidth
    const newEndWidth = endWidth < 0 ? undefined : endWidth
    const vertex: AcDbPolylineVertex = {
      x: pt.x,
      y: pt.y,
      bulge: bulge,
      startWidth: newStartWidth,
      endWidth: newEndWidth
    }
    this._geo.addVertexAt(index, vertex)
  }

  /**
   * This function removes a vertex from the polyline at the specified index.
   *
   * @param index Input index (0 based) of the vertex to remove
   * @throws Error if the index is out of bounds
   */
  removeVertexAt(index: number) {
    this._geo.removeVertexAt(index)
  }

  /**
   * This function resets the polyline by optionally retaining some vertices.
   * If reuse is true, the numVerts number of vertices are left intact and all vertices
   * beyond that number are deleted. If reuse is false, numVerts is ignored and all
   * existing vertex information will be deleted.
   *
   * @param reuse Input Boolean indicating whether or not to retain some vertices
   * @param numVerts Input number of vertices to retain (only used when reuse is true)
   */
  reset(reuse: boolean, numVerts?: number) {
    this._geo.reset(reuse, numVerts)
  }

  /**
   * Gets the 2D location of a vertex at the specified index.
   *
   * The point is returned in the polyline's own object coordinate system (OCS).
   *
   * @param index - The index (0-based) of the vertex
   * @returns The 2D point location of the vertex
   *
   * @example
   * ```typescript
   * const point2d = polyline.getPoint2dAt(0);
   * console.log(`Vertex 0: ${point2d.x}, ${point2d.y}`);
   * ```
   */
  getPoint2dAt(index: number): AcGePoint2d {
    return this._geo.getPointAt(index)
  }

  /**
   * Gets the 3D location of a vertex at the specified index.
   *
   * The point is returned in World Coordinates, with the Z-coordinate
   * set to the polyline's elevation.
   *
   * @param index - The index (0-based) of the vertex
   * @returns The 3D point location of the vertex
   *
   * @example
   * ```typescript
   * const point3d = polyline.getPoint3dAt(0);
   * console.log(`Vertex 0: ${point3d.x}, ${point3d.y}, ${point3d.z}`);
   * ```
   */
  getPoint3dAt(index: number): AcGePoint3d {
    const vertex = this.getPoint2dAt(index)
    return this.ocsPointToWcs(vertex.x, vertex.y)
  }

  /**
   * Gets the bulge of the segment starting at the vertex with the specified
   * index, mirroring ObjectARX `AcDbPolyline::getBulgeAt()`.
   *
   * The bulge is `tan(θ / 4)` where `θ` is the included angle of the arc
   * segment; `0` means a straight segment and a negative value a clockwise
   * arc.
   *
   * @param index - The index (0-based) of the vertex
   * @returns The bulge value, or `0` when the index is out of range
   */
  getBulgeAt(index: number): number {
    return this._geo.vertices[index]?.bulge || 0
  }

  /**
   * Sets the bulge of the segment starting at the vertex with the specified
   * index, mirroring ObjectARX `AcDbPolyline::setBulgeAt()`.
   *
   * @param index - The index (0-based) of the vertex
   * @param bulge - The new bulge value (`tan(θ / 4)`)
   */
  setBulgeAt(index: number, bulge: number) {
    const vertex = this._geo.vertices[index]
    if (!vertex) return
    const pt = this.getPoint2dAt(index)
    const startWidth = vertex.startWidth ?? -1
    const endWidth = vertex.endWidth ?? -1
    this.removeVertexAt(index)
    this.addVertexAt(index, pt, bulge, startWidth, endWidth)
  }

  /**
   * Sets the 2D location of a vertex at the specified index in OCS,
   * mirroring ObjectARX `AcDbPolyline::setPointAt()`.
   *
   * @param index - The index (0-based) of the vertex
   * @param pt - The new vertex location in the polyline OCS
   */
  setPointAt(index: number, pt: AcGePoint2d) {
    const vertex = this._geo.vertices[index]
    if (!vertex) return
    const bulge = vertex.bulge ?? 0
    const startWidth = vertex.startWidth ?? -1
    const endWidth = vertex.endWidth ?? -1
    this.removeVertexAt(index)
    this.addVertexAt(index, pt, bulge, startWidth, endWidth)
  }

  /**
   * Gets the start width of the segment starting at the vertex with the
   * specified index, mirroring ObjectARX `AcDbPolyline::getWidthsAt()`.
   *
   * @param index - The index (0-based) of the vertex
   * @returns The start width, or `0` when it is not set
   */
  getStartWidthAt(index: number): number {
    return this._geo.vertices[index]?.startWidth ?? 0
  }

  /**
   * Gets the end width of the segment starting at the vertex with the
   * specified index, mirroring ObjectARX `AcDbPolyline::getWidthsAt()`.
   *
   * @param index - The index (0-based) of the vertex
   * @returns The end width, or `0` when it is not set
   */
  getEndWidthAt(index: number): number {
    return this._geo.vertices[index]?.endWidth ?? 0
  }

  /**
   * Explodes this polyline into one {@link AcDbLine} or {@link AcDbArc} per
   * segment, like AutoCAD EXPLODE.
   *
   * The generated entities keep the elevation, normal, thickness and general
   * properties of the polyline. Segment widths are discarded, as in AutoCAD.
   * A polyline with fewer than two vertices cannot be exploded.
   */
  protected override subExplode() {
    return acdbExplodeBulgePath(this._geo.vertices, {
      closed: this.closed,
      elevation: this._elevation,
      normal: this._normal,
      thickness: this._thickness
    }).map(curve => curve.setPropertiesFrom(this))
  }

  /**
   * Joins a contiguous line, arc, or open polyline at a shared endpoint into
   * one LWPOLYLINE, like AutoCAD JOIN with a polyline as the source object.
   */
  protected override subJoinEntity(other: AcDbEntity) {
    return acdbJoinToPolyline(this, [other])
  }

  /**
   * Joins contiguous lines, arcs, and open polylines in `others` into one
   * LWPOLYLINE.
   */
  protected override subJoinEntities(others: readonly AcDbEntity[]) {
    return acdbJoinToPolyline(this, others)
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
   * For a polyline, the grip points are all the vertices. When the **GRIPS**
   * system variable is `2`, midpoint grips are also returned for each segment.
   *
   * @returns Array of grip points (vertices, then optional segment midpoints)
   *
   * @example
   * ```typescript
   * const gripPoints = polyline.subGetGripPoints();
   * // gripPoints contains all vertices of the polyline
   * ```
   */
  subGetGripPoints() {
    const gripPoints = new Array<AcGePoint3d>()
    for (let index = 0; index < this.numberOfVertices; ++index) {
      gripPoints.push(this.getPoint3dAt(index))
    }
    if (this.shouldIncludeSegmentMidpointGrips()) {
      this.appendSegmentMidpointGrips(gripPoints)
    }
    return gripPoints
  }

  /** @inheritdoc */
  subMoveGripPointsAt(indices: number[], offset: AcGeVector3dLike) {
    const vertexCount = this.numberOfVertices
    const includeMidpoints = this.shouldIncludeSegmentMidpointGrips()
    const segmentCount = includeMidpoints ? this.getSegmentCount() : 0
    // Grips are exposed in WCS; 2D vertices are stored in OCS.
    const ocsOffset = acgeTransformWcsPointToOcs(offset, this._normal)

    acdbForEachGripIndex(indices, index => {
      if (index < vertexCount) {
        acdbMovePolyline2dVertexAt(this._geo.vertices, index, ocsOffset)
        return
      }
      if (!includeMidpoints || index >= vertexCount + segmentCount) {
        return
      }
      const segmentIndex = index - vertexCount
      acdbMovePolyline2dVertexAt(this._geo.vertices, segmentIndex, ocsOffset)
      acdbMovePolyline2dVertexAt(
        this._geo.vertices,
        (segmentIndex + 1) % vertexCount,
        ocsOffset
      )
    })
    return this
  }

  /**
   * Stretch points are vertices only (AutoCAD excludes segment midpoint grips).
   */
  override subGetStretchPoints() {
    const stretchPoints = new Array<AcGePoint3d>()
    for (let index = 0; index < this.numberOfVertices; ++index) {
      stretchPoints.push(this.getPoint3dAt(index))
    }
    return stretchPoints
  }

  /**
   * Moves the selected polyline vertices by the given offset.
   */
  override subMoveStretchPointsAt(indices: number[], offset: AcGeVector3dLike) {
    if (indices.length === 0) return this
    const ocsOffset = acgeTransformWcsPointToOcs(offset, this._normal)
    const vertexCount = this.numberOfVertices
    acdbForEachGripIndex(indices, index => {
      if (index < vertexCount) {
        acdbMovePolyline2dVertexAt(this._geo.vertices, index, ocsOffset)
      }
    })
    return this
  }

  /**
   * Returns whether segment midpoint grips should be included.
   *
   * Matches AutoCAD **GRIPS** = `2`.
   */
  private shouldIncludeSegmentMidpointGrips() {
    return this.getGripsMode() >= 2
  }

  /**
   * Reads the current **GRIPS** system variable value.
   */
  private getGripsMode() {
    try {
      const value = AcDbSysVarManager.instance().getVar(
        AcDbSystemVariables.GRIPS,
        this.database
      )
      return typeof value === 'number' ? value : 2
    } catch {
      return 2
    }
  }

  /**
   * Returns the number of editable polyline segments.
   */
  private getSegmentCount() {
    const vertexCount = this.numberOfVertices
    if (vertexCount < 2) {
      return 0
    }
    return this.closed ? vertexCount : vertexCount - 1
  }

  /**
   * Appends one midpoint grip for each polyline segment.
   */
  private appendSegmentMidpointGrips(gripPoints: AcGePoint3d[]) {
    const geo = this._geo
    const elevation = this._elevation
    const segmentCount = this.getSegmentCount()
    const vertexCount = geo.numberOfVertices

    for (let index = 0; index < segmentCount; index++) {
      const segmentSnaps: AcGePoint3d[] = []
      acdbCollectPolyline2dSegmentOsnapPoints(
        geo.getPointAt(index),
        geo.getPointAt((index + 1) % vertexCount),
        geo.vertices[index]?.bulge,
        elevation,
        AcDbOsnapMode.MidPoint,
        { x: 0, y: 0, z: 0 },
        segmentSnaps
      )
      for (const snap of segmentSnaps) {
        gripPoints.push(this.ocsPointToWcs(snap.x, snap.y))
      }
    }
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
          snapPoints.push(this.getPoint3dAt(index))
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
   * Transforms this polyline by the specified matrix.
   *
   * The lightweight polyline stores 2D vertices plus a shared elevation, so we
   * transform each vertex in 3D and then write the projected XY values back.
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
    const widthScale = acdbUniformScaleFactor(matrix)

    this._geo.vertices.forEach(vertex => {
      const transformedPoint = toNewOcs(vertex.x, vertex.y)
      vertex.x = transformedPoint.x
      vertex.y = transformedPoint.y
      elevation = transformedPoint.z
      if (flipBulge && vertex.bulge != null) {
        vertex.bulge = -vertex.bulge
      }
      // Segment widths follow the scale like AutoCAD SCALE.
      if (vertex.startWidth != null) vertex.startWidth *= widthScale
      if (vertex.endWidth != null) vertex.endWidth *= widthScale
    })

    this._elevation = elevation
    this._thickness *= acdbScaleAlongNormal(this._normal, matrix)
    this._normal.copy(normal)
    ;(
      this._geo as AcGePolyline2d<AcDbPolylineVertex> & {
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
              items => this.setVerticesFromProperties(items),
              ['bulge', 'startWidth', 'endWidth']
            ),
            acdbCreateProperty(
              'constantWidth',
              'float',
              () => this.resolveConstantWidth() ?? 0,
              (value: number) => {
                if (!Number.isFinite(value) || value < 0) return
                this.setVerticesFromProperties(
                  this._geo.vertices.map(vertex => ({
                    x: vertex.x,
                    y: vertex.y,
                    z: 0,
                    bulge: vertex.bulge ?? 0,
                    startWidth: value,
                    endWidth: value
                  }))
                )
              }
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
            acdbCreateProperty(
              'thickness',
              'float',
              () => this.thickness,
              (value: number) => {
                this.thickness = value
              }
            ),
            ...acdbVector3dProperties('normal', () => this.normal)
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
   * Replaces all vertices with the edited values from the property palette.
   * The vertex count must not change; mismatched input is ignored.
   */
  private setVerticesFromProperties(items: AcDbPointArrayItem[]) {
    const current = this._geo.vertices
    if (items.length !== current.length) return
    const vertices = items.map((item, index) => {
      const width = (value: number | undefined) =>
        value != null && Number.isFinite(value) && value > 0 ? value : undefined
      return {
        x: item.x,
        y: item.y,
        bulge: item.bulge ?? 0,
        startWidth: width(item.startWidth),
        endWidth: width(item.endWidth),
        identifier: current[index].identifier
      }
    })
    this._geo.reset(false)
    vertices.forEach((vertex, index) => this._geo.addVertexAt(index, vertex))
  }

  /**
   * Thin centerline → `lineStrip`. Any wide polyline (fill + visibility
   * centerline stroke) stays unbatched — closed / nearly-closed use
   * `offsetRing`, open bands use `area` + `lines` grouped together.
   *
   * @internal
   */
  override get directBatchPrimitive() {
    if (!this.hasRenderableWidth()) return 'lineStrip' as const
    // Wide polylines draw a fill plus a centerline hairline so sub-pixel
    // world widths stay visible. That is never a single direct-batch payload.
    return null
  }

  /**
   * Draws this polyline using the specified renderer.
   *
   * This method renders the polyline as a series of connected line segments
   * using the polyline's current style properties.
   *
   * @param renderer - The renderer to use for drawing
   * @returns The rendered polyline entity, or undefined if drawing failed
   */
  subWorldDraw(renderer: AcGiRenderer) {
    const tessellateOptions = acdbDrawTessellateOptions(renderer)
    const centerline = this._geo.tessellate(tessellateOptions)
    const widthProfile = this.createWidthProfile(tessellateOptions)
    if (widthProfile != null) {
      // Closed and nearly-closed open wide polylines (first≈last, common in
      // DWG exports that omit the closed flag) prefer the index-aligned
      // offsetRing path. Falling through to multi-quad area fills can nest
      // overlapping segment quads as holes in AcGeArea2d.buildHierarchy and
      // drop wall segments non-deterministically.
      const preferOffsetRing =
        this.closed ||
        isNearlyClosedWidePolyline(normalizeCenterline(widthProfile, false))
      if (preferOffsetRing) {
        const ring = createClosedWidePolylineOffsetRing(widthProfile)
        if (ring != null) {
          const traits = renderer.subEntityTraits
          traits.fillType = {
            solidFill: true,
            patternAngle: 0,
            definitionLines: []
          }
          return renderer.offsetRing(
            ring.outer.map(point => this.ocsPointToWcs(point.x, point.y)),
            ring.inner.map(point => this.ocsPointToWcs(point.x, point.y))
          )
        }
      }
      const areas = createWidePolylineArea(widthProfile, this.closed)
      if (areas != null) {
        const traits = renderer.subEntityTraits
        const previousFillType = traits.fillType
        traits.fillType = {
          solidFill: true,
          patternAngle: 0,
          definitionLines: []
        }
        const entities = areas.map(area => {
          this.mapAreaLoopsToWcs(area)
          return renderer.area(area)
        })
        // Restore before the hairline stroke — lines must not inherit solid fill.
        traits.fillType = previousFillType
        // Hairline centerline so open wide bands stay visible when their
        // world-space width projects to ≪ 1 device pixel (title blocks).
        // Closed rings already get a centerline from renderer.offsetRing.
        const strokePoints = widthProfile.map(sample =>
          this.ocsPointToWcs(sample.x, sample.y)
        )
        // createWidthProfile omits the seam for closed paths; close the stroke.
        if (this.closed && strokePoints.length >= 2) {
          strokePoints.push(strokePoints[0])
        }
        if (strokePoints.length >= 2) {
          entities.push(renderer.lines(strokePoints))
        }
        return entities.length === 1 ? entities[0] : renderer.group(entities)
      }
    }

    const points: AcGePoint3d[] = []
    centerline.forEach(point =>
      points.push(this.ocsPointToWcs(point.x, point.y))
    )
    return renderer.lines(points)
  }

  /**
   * Remaps filled wide-polyline loops from OCS into WCS XY for plan drawing.
   * Full 3D tipping of area fills is not supported by {@link AcGeArea2d}.
   */
  private mapAreaLoopsToWcs(area: AcGeArea2d) {
    if (this._normal.x === 0 && this._normal.y === 0 && this._normal.z === 1) {
      return
    }
    for (const loop of area.loops) {
      if (!('vertices' in loop)) continue
      for (const vertex of loop.vertices) {
        const wcs = this.ocsPointToWcs(vertex.x, vertex.y)
        vertex.x = wcs.x
        vertex.y = wcs.y
      }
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
    filer.writeSubclassMarker('AcDbPolyline')
    filer.writeInt32(90, this.numberOfVertices)
    filer.writeInt16(70, this.closed ? 1 : 0)

    const constantWidth = this.resolveConstantWidth()
    if (constantWidth != null) {
      // Group 43 replaces per-vertex 40/41 when every segment has the same width.
      filer.writeDouble(43, constantWidth)
    }
    filer.writeDouble(38, this.elevation)
    if (this.thickness !== 0) {
      filer.writeDouble(39, this.thickness)
    }

    const vertices = this._geo.vertices
    for (let i = 0; i < vertices.length; ++i) {
      const vertex = vertices[i]
      filer.writePoint2d(10, this.getPoint2dAt(i))
      if (constantWidth == null) {
        if (vertex.startWidth != null) {
          filer.writeDouble(40, vertex.startWidth)
        }
        if (vertex.endWidth != null) {
          filer.writeDouble(41, vertex.endWidth)
        }
      }
      const bulge = vertex.bulge ?? 0
      if (bulge !== 0) {
        filer.writeDouble(42, bulge)
      }
      if (vertex.identifier != null) {
        filer.writeInt32(91, vertex.identifier)
      }
    }
    filer.writeVector3d(210, this.normal)
    return this
  }

  /**
   * Writes this LWPOLYLINE as a legacy R12 POLYLINE + VERTEX + SEQEND sequence.
   *
   * Used when the target DXF version does not support LWPOLYLINE.
   */
  dxfOutAs2dPolyline(filer: AcDbDxfFiler, allXdata = false) {
    filer.writeHandle(5, this.objectId)
    this.dxfOutExtensionDictionary(filer)
    filer.writeObjectId(330, this.ownerId)
    filer.writeSubclassMarker('AcDbEntity')
    filer.writeString(8, this.layer)
    filer.writeString(6, this.lineType)
    filer.writeDouble(48, this.linetypeScale)
    filer.writeInt16(60, this.visibility ? 0 : 1)
    filer.writeCmColor(this.color)
    filer.writeLineWeight(370, this.lineWeight)
    filer.writeTransparency(this.transparency)
    const owner = this.database?.tables.blockTable.getIdAt(this.ownerId)
    if (owner?.isPaperSapce) {
      filer.writeInt16(67, 1)
    }
    filer.writeSubclassMarker('AcDb2dPolyline')
    filer.writeInt16(66, this.numberOfVertices > 0 ? 1 : 0)
    filer.writeDouble(10, 0)
    filer.writeDouble(20, 0)
    filer.writeDouble(30, this.elevation)
    if (this.thickness !== 0) {
      filer.writeDouble(39, this.thickness)
    }
    filer.writeInt16(70, this.closed ? 1 : 0)
    // POLYLINE 40/41 are the default widths of vertices without 40/41.
    const constantWidth = this.resolveConstantWidth()
    if (constantWidth != null) {
      filer.writeDouble(40, constantWidth)
      filer.writeDouble(41, constantWidth)
    }
    filer.writeVector3d(210, this.normal)
    if (allXdata) {
      this.dxfOutXData(filer)
    }

    for (let i = 0; i < this.numberOfVertices; ++i) {
      const vertex = this._geo.vertices[i]
      filer.writeStart('VERTEX')
      filer.writeHandle(5, this.database?.generateHandle())
      filer.writeObjectId(330, this.objectId)
      filer.writeSubclassMarker('AcDbEntity')
      filer.writeSubclassMarker('AcDbVertex')
      filer.writeSubclassMarker('AcDb2dVertex')
      filer.writePoint3d(10, {
        x: this.getPoint2dAt(i).x,
        y: this.getPoint2dAt(i).y,
        z: this.elevation
      })
      if (constantWidth == null) {
        if (vertex?.startWidth) filer.writeDouble(40, vertex.startWidth)
        if (vertex?.endWidth) filer.writeDouble(41, vertex.endWidth)
      }
      const bulge = vertex?.bulge ?? 0
      if (bulge !== 0) {
        filer.writeDouble(42, bulge)
      }
      filer.writeInt16(70, 0)
    }
    filer.writeStart('SEQEND')
    filer.writeHandle(5, this.database?.generateHandle())
    filer.writeObjectId(330, this.objectId)
    filer.writeSubclassMarker('AcDbEntity')
    return this
  }

  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbPolyline')

    this.reset(false)
    let closed = false
    let elevation = this.elevation
    let thickness = this.thickness
    let nx = this.normal.x
    let ny = this.normal.y
    let nz = this.normal.z
    let constantWidth = -1
    let pendingX = 0
    let pendingY = 0
    let hasPending = false
    let bulge = 0
    let startWidth = -1
    let endWidth = -1
    let vertexId: number | undefined
    let vertexIndex = 0

    const flushVertex = () => {
      if (!hasPending) return
      const sw = startWidth < 0 ? constantWidth : startWidth
      const ew = endWidth < 0 ? constantWidth : endWidth
      _dxfInVertex.x = pendingX
      _dxfInVertex.y = pendingY
      this.addVertexAt(vertexIndex++, _dxfInVertex, bulge, sw, ew)
      if (vertexId != null) {
        const vertex = this._geo.vertices[vertexIndex - 1]
        if (vertex) vertex.identifier = vertexId
      }
      hasPending = false
      bulge = 0
      startWidth = -1
      endWidth = -1
      vertexId = undefined
    }

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)
      switch (code) {
        case 90:
          // Vertex count — informational; ignore.
          break
        case 70:
          closed = (n & 1) !== 0
          break
        case 43:
          constantWidth = n
          break
        case 38:
          elevation = n
          break
        case 39:
          thickness = n
          break
        case 10:
          flushVertex()
          pendingX = n
          pendingY = 0
          hasPending = true
          break
        case 20:
          pendingY = n
          break
        case 40:
          startWidth = n
          break
        case 41:
          endWidth = n
          break
        case 42:
          bulge = n
          break
        case 91:
          vertexId = n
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

    flushVertex()
    this.closed = closed
    this.elevation = elevation
    this.thickness = thickness
    if (nx * nx + ny * ny + nz * nz > 0) {
      this.normal.set(nx, ny, nz).normalize()
    }
    return this
  }

  /**
   * Returns a single constant width when every vertex uses that same start and
   * end width; otherwise `undefined` so per-vertex 40/41 codes are written.
   */
  private resolveConstantWidth(): number | undefined {
    const vertices = this._geo.vertices
    if (vertices.length === 0) return undefined

    let common: number | undefined
    for (const vertex of vertices) {
      const startWidth = vertex.startWidth
      const endWidth = vertex.endWidth
      if (startWidth == null && endWidth == null) {
        if (common != null && common !== 0) return undefined
        common = common ?? 0
        continue
      }
      const start = startWidth ?? 0
      const end = endWidth ?? 0
      if (start !== end) return undefined
      if (common == null) {
        common = start
      } else if (common !== start) {
        return undefined
      }
    }

    // Default LWPOLYLINE width is 0; omit group 43 unless there is actual width.
    return common != null && common !== 0 ? common : undefined
  }

  /**
   * True when any vertex carries a start/end width above the render epsilon.
   * Matches the width gate used by {@link createWidthProfile}.
   */
  private hasRenderableWidth(): boolean {
    const vertices = this._geo.vertices
    for (let i = 0; i < vertices.length; i++) {
      const startWidth = Math.max(0, vertices[i].startWidth ?? 0)
      const endWidth = Math.max(0, vertices[i].endWidth ?? 0)
      if (startWidth > WIDTH_EPSILON || endWidth > WIDTH_EPSILON) {
        return true
      }
    }
    return false
  }

  /**
   * Builds a sampled centerline profile carrying interpolated width values.
   *
   * This method converts polyline vertices (including bulge-based arc segments)
   * into a point list where each sampled point stores:
   * - 2D position on the centerline
   * - Effective width at that position
   *
   * For each segment:
   * - Width starts from the segment start vertex `startWidth`
   * - Width ends at the segment start vertex `endWidth`
   * - Width transitions linearly along sampled points
   *
   * Closed polylines avoid duplicating the seam point; open polylines include
   * full start/end coverage.
   *
   * @returns A width profile suitable for wide-line loop construction, or `null`
   * if the polyline has insufficient geometry or no renderable width.
   */
  private createWidthProfile(
    tessellateOptions?: AcGeTessellateOptions
  ): WidePolylinePoint[] | null {
    const vertices = this._geo.vertices
    const count = vertices.length
    if (count < 2) return null

    const segmentCount = this.closed ? count : count - 1
    const points: WidePolylinePoint[] = []
    let hasRenderableWidth = false

    for (let i = 0; i < segmentCount; i++) {
      const startVertex = vertices[i]
      const endVertex = vertices[(i + 1) % count]
      const startWidth = Math.max(0, startVertex.startWidth ?? 0)
      const endWidth = Math.max(0, startVertex.endWidth ?? 0)
      if (startWidth > WIDTH_EPSILON || endWidth > WIDTH_EPSILON) {
        hasRenderableWidth = true
      }

      const sampled = this.sampleSegment(
        startVertex,
        endVertex,
        tessellateOptions
      )
      const lastIndex = sampled.length - 1
      for (let j = 0; j <= lastIndex; j++) {
        if (j === 0 && points.length > 0) {
          continue
        }
        if (this.closed && i === segmentCount - 1 && j === lastIndex) {
          continue
        }
        const t = lastIndex > 0 ? j / lastIndex : 0
        points.push({
          x: sampled[j].x,
          y: sampled[j].y,
          width: lerp(startWidth, endWidth, t)
        })
      }
    }

    return hasRenderableWidth && points.length >= 2 ? points : null
  }

  /**
   * Samples one polyline segment into a point sequence.
   *
   * If the start vertex contains a non-zero bulge, this segment is treated as an
   * arc and sampled via {@link AcGeCircArc2d}. Otherwise, the method returns the
   * two segment endpoints as a straight segment.
   *
   * @param startVertex - Segment start vertex. Its `bulge` controls whether arc
   * sampling is used.
   * @param endVertex - Segment end vertex.
   * @returns Sampled points in segment order (start to end), always at least two
   * points for the straight fallback path.
   */
  private sampleSegment(
    startVertex: AcDbPolylineVertex,
    endVertex: AcDbPolylineVertex,
    tessellateOptions?: AcGeTessellateOptions
  ): AcGePoint2d[] {
    if (startVertex.bulge && Math.abs(startVertex.bulge) > WIDTH_EPSILON) {
      const arc = new AcGeCircArc2d(startVertex, endVertex, startVertex.bulge)
      const sampled = arc.tessellate(tessellateOptions)
      if (sampled.length > 1) {
        return sampled.map(point => new AcGePoint2d(point.x, point.y))
      }
    }
    return [
      new AcGePoint2d(startVertex.x, startVertex.y),
      new AcGePoint2d(endVertex.x, endVertex.y)
    ]
  }

  /**
   * Constructs a temporary {@link AcDbPolyline} from a planar vertex list.
   *
   * Other curve types use this factory when they need polyline offset or side-test
   * behavior without persisting an intermediate entity in the database. Vertices are
   * added in list order with zero bulge; arc segments are not represented.
   *
   * @param points - 2D vertices in WCS (XY), at least one point
   * @param closed - Whether the path forms a closed loop for offset and side tests
   * @returns A new lightweight polyline with the given topology
   */
  static from2dPoints(points: AcGePoint2d[], closed: boolean): AcDbPolyline {
    const polyline = new AcDbPolyline()
    points.forEach((point, index) => polyline.addVertexAt(index, point))
    polyline.closed = closed
    return polyline
  }

  /**
   * Creates a polyline entity from {@link AcGePolyline2d} geometry.
   *
   * @param geo - Source polyline geometry
   * @returns Polyline entity with matching vertices and closed flag
   */
  static fromGePolyline(geo: AcGePolyline2d): AcDbPolyline {
    const polyline = new AcDbPolyline()
    geo.vertices.forEach((vertex, index) => {
      polyline.addVertexAt(
        index,
        new AcGePoint2d(vertex.x, vertex.y),
        vertex.bulge ?? 0
      )
    })
    polyline.closed = geo.closed
    return polyline
  }

  override getOffsetCurves(offsetDist: number): AcDbCurve[] {
    const curve = this.createOffsetCurve(offsetDist)
    return curve ? [curve] : []
  }

  override getOffsetSideAtPoint(wcsPoint: AcGePoint3dLike): 1 | -1 {
    const point = acgeTransformWcsPointToOcs(wcsPoint, this._normal)
    const n = this.numberOfVertices
    let bestDist = Infinity
    let bestSide: 1 | -1 = 1
    const segCount = this.closed ? n : n - 1
    for (let i = 0; i < segCount; i++) {
      const a = this.getPoint2dAt(i)
      const b = this.getPoint2dAt((i + 1) % n)
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len2 = dx * dx + dy * dy
      if (len2 === 0) continue
      const bulge = this.getBulgeAt(i)
      // Same threshold as the offset, which treats smaller bulges as lines.
      if (AcGeTol.isPositive(Math.abs(bulge))) {
        const arc = new AcGeCircArc2d(a, b, bulge)
        const nearest = arc.nearestPoint(point)
        const d = (point.x - nearest.x) ** 2 + (point.y - nearest.y) ** 2
        if (d < bestDist) {
          bestDist = d
          const inside =
            Math.hypot(point.x - arc.center.x, point.y - arc.center.y) <
            arc.radius
          // The center is on the left of a counterclockwise arc.
          bestSide = inside !== arc.clockwise ? 1 : -1
        }
        continue
      }
      const t = Math.max(
        0,
        Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2)
      )
      const d = (point.x - a.x - t * dx) ** 2 + (point.y - a.y - t * dy) ** 2
      if (d < bestDist) {
        bestDist = d
        bestSide = dx * (point.y - a.y) - dy * (point.x - a.x) >= 0 ? 1 : -1
      }
    }
    return bestSide
  }

  private createOffsetCurve(offsetDist: number): AcDbPolyline | null {
    const results = this._geo.offset(offsetDist)
    if (results.length === 0) return null
    const curve = AcDbPolyline.fromGePolyline(results[0])
    curve.elevation = this._elevation
    curve.normal = this._normal
    return curve
  }

  /** Parameter / split / extend helper over the OCS vertex path. */
  private pathOps(): AcDbCurvePathOps {
    const normal = this._normal
    const elevation = this._elevation
    return new AcDbCurvePathOps(
      this._geo.vertices.map(v => ({
        x: v.x,
        y: v.y,
        z: 0,
        bulge: v.bulge,
        startWidth: v.startWidth,
        endWidth: v.endWidth
      })),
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
   * Replaces the vertex list. When `source` is given, per-vertex data such as
   * widths and identifiers is kept from the matching source vertex.
   */
  private setPathVertices(
    vertices: readonly AcDbCurvePathVertex[],
    closed: boolean,
    source?: readonly AcDbPolylineVertex[]
  ) {
    const next: AcDbPolylineVertex[] = vertices.map((v, i) => {
      const vertex: AcDbPolylineVertex = {
        ...(source?.[i] ?? {}),
        x: v.x,
        y: v.y,
        bulge: v.bulge ?? 0
      }
      if (!source) {
        vertex.startWidth = v.startWidth
        vertex.endWidth = v.endWidth
      }
      return vertex
    })
    this._geo = new AcGePolyline2d(next, closed)
  }

  /**
   * Start parameter (`0`). The parameter of a polyline is
   * `vertexIndex + fraction`, where the fraction is measured along the arc
   * length (bulge arcs: angle fraction) of that segment.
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
   * point on the natural extension of the first segment (param `< 0`) or the
   * last segment (param `> endParam`) is accepted as well.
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
   * Splits into {@link AcDbPolyline} pieces. Bulges of partial arc segments
   * and start / end widths at the cut points are recomputed; elevation,
   * normal and thickness are kept.
   */
  override getSplitCurves(params: readonly number[]): AcDbCurve[] {
    return this.pathOps().split(params, vertices => {
      const piece = acdbDetachSplitPiece(this.clone())
      piece.setPathVertices(vertices, false)
      return piece
    })
  }

  /**
   * Extends the first (`newParam < 0`) or last (`newParam > endParam`)
   * segment of an open polyline. Line segments move their end vertex along
   * the segment direction; arc segments keep center and radius and get a new
   * bulge.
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

/**
 * Offsets a planar vertex path using {@link acgeOffsetVertexPath} and wraps the
 * result as an {@link AcDbPolyline}.
 *
 * @param points - Sampled or vertex-derived 2D path in WCS (XY)
 * @param closed - Whether the path is treated as a closed polygon for offsetting
 * @param offsetDist - Signed offset distance in drawing units (see {@link AcDbCurve#getOffsetCurves})
 * @returns The first offset polyline, or `null` when the path has fewer than two points
 * or offsetting fails
 */
export function acdbOffsetVertexPathAsPolyline(
  points: AcGePoint2d[],
  closed: boolean,
  offsetDist: number
): AcDbPolyline | null {
  const geo = acgeOffsetVertexPath(points, closed, offsetDist)
  return geo ? AcDbPolyline.fromGePolyline(geo) : null
}

const WIDTH_EPSILON = 1e-6
const MITER_LIMIT = 4

/**
 * A sampled centerline point with local width used for wide polyline rendering.
 */
interface WidePolylinePoint {
  x: number
  y: number
  width: number
}

/**
 * Closed wide polyline whose inner offset did not collapse.
 *
 * Both loops keep centerline order, so index `i` is one sample's two sides.
 * Returns `null` when a side is missing or the counts differ; the caller then
 * uses {@link createWidePolylineArea}.
 */
function createClosedWidePolylineOffsetRing(points: WidePolylinePoint[]): {
  outer: Array<{ x: number; y: number }>
  inner: Array<{ x: number; y: number }>
} | null {
  const centerline = normalizeCenterline(points, true)
  if (centerline.length < 2) return null
  const { left, right } = createWidePolylineBoundaries(centerline, true)
  const leftLoop = compactBoundaryLoop(left)
  const rightLoop = compactBoundaryLoop(right)
  if (!isRenderableLoop(leftLoop) || !isRenderableLoop(rightLoop)) return null
  if (leftLoop.length !== rightLoop.length) return null
  const leftArea = Math.abs(calculateSignedArea(leftLoop))
  const rightArea = Math.abs(calculateSignedArea(rightLoop))
  const [outer, inner] =
    leftArea >= rightArea ? [leftLoop, rightLoop] : [rightLoop, leftLoop]
  return { outer, inner }
}

/**
 * Builds renderable filled area(s) for a wide polyline.
 *
 * Open wide polylines are tessellated into per-segment quads so the stroke band
 * follows the centerline without enclosing interior regions when the path bends
 * back on itself. Closed wide polylines are represented as two loops (outer +
 * inner hole) so the stroke ring does not degenerate into a self-intersecting
 * polygon.
 *
 * A path that revisits a point (a closed polyline missing the closed flag, or
 * an open polyline with a retraced/orthogonal corner) is split into subpaths
 * by {@link splitWidePolylineProfileAtRevisits} so each strokes independently.
 * Each subpath gets its own {@link AcGeArea2d} rather than sharing one: in
 * `AcGeArea2d`, only the first loop added is the outer loop and every loop
 * after it is an inner hole, so pouring a second subpath's loops into the
 * first subpath's area turned its own outer band into a (wrong) hole and
 * silently dropped it (#730).
 *
 * @param points - Centerline samples with per-point widths.
 * @param closed - Whether the source polyline is topologically closed.
 * @returns One area per renderable subpath, or `null` when none could be
 * constructed.
 */
function createWidePolylineArea(
  points: WidePolylinePoint[],
  closed: boolean
): AcGeArea2d[] | null {
  if (points.length < 2) return null
  if (closed) {
    const area = createWidePolylineAreaForSingleProfile(points, true)
    return area ? [area] : null
  }

  const subpaths = splitWidePolylineProfileAtRevisits(points)
  const areas: AcGeArea2d[] = []
  for (const subpath of subpaths) {
    const part = createWidePolylineAreaForSingleProfile(subpath, false)
    if (part == null) {
      continue
    }
    areas.push(part)
  }
  return areas.length > 0 ? areas : null
}

function createWidePolylineAreaForSingleProfile(
  points: WidePolylinePoint[],
  closed: boolean
) {
  const centerline = normalizeCenterline(points, closed)
  if (centerline.length < 2) return null

  const { left, right } = createWidePolylineBoundaries(centerline, closed)
  if (countBoundaryPoints(left) < 2 || countBoundaryPoints(right) < 2) {
    return null
  }

  const area = new AcGeArea2d()
  if (closed) {
    const leftLoop = compactBoundaryLoop(left)
    const rightLoop = compactBoundaryLoop(right)
    const leftOk = isRenderableLoop(leftLoop)
    const rightOk = isRenderableLoop(rightLoop)
    if (!leftOk && !rightOk) {
      return null
    }
    // When half-width >= centerline radius (e.g. Blowoff circle with
    // width == diameter), the inner offset collapses to a point. Keep the
    // outer loop alone as a solid filled disk instead of aborting to stroke.
    if (!leftOk || !rightOk) {
      area.add(new AcGePolyline2d(leftOk ? leftLoop : rightLoop, true))
      return area
    }
    const leftArea = Math.abs(calculateSignedArea(leftLoop))
    const rightArea = Math.abs(calculateSignedArea(rightLoop))
    const [outer, inner] =
      leftArea >= rightArea ? [leftLoop, rightLoop] : [rightLoop, leftLoop]
    area.add(new AcGePolyline2d(outer, true))
    area.add(new AcGePolyline2d(inner, true))
    return area
  }

  if (
    (isNearlyClosedWidePolyline(centerline) &&
      tryAddClosedOffsetWidePolylineRing(area, centerline)) ||
    addOpenWidePolylineBand(area, left, right)
  ) {
    return area
  }
  return null
}

/**
 * Splits a sampled centerline when it revisits the same point so each subpath
 * can be stroked independently without forming one enclosing fill region.
 *
 * When the final sample closes back onto the current segment start (open
 * polylines that repeat the first vertex instead of setting the closed flag),
 * emit that span once and stop. Re-emitting the same span as a tail produces
 * duplicate quads that cancel each other when nested as holes.
 */
function splitWidePolylineProfileAtRevisits(points: WidePolylinePoint[]) {
  if (points.length < 2) {
    return [points]
  }

  const subpaths: WidePolylinePoint[][] = []
  let segmentStart = 0
  const firstIndexByKey = new Map<string, number>()

  for (let i = 0; i < points.length; i++) {
    const key = widePolylinePointKey(points[i])
    const firstIndex = firstIndexByKey.get(key)
    if (firstIndex != null && i - firstIndex > 1) {
      const subpath = points.slice(segmentStart, i + 1)
      if (subpath.length >= 2) {
        subpaths.push(subpath)
      }
      // Final sample closed back onto the segment start — do not also emit
      // the identical span as a trailing subpath.
      if (firstIndex === segmentStart && i === points.length - 1) {
        return subpaths.length > 0 ? subpaths : [points]
      }
      segmentStart = firstIndex
      firstIndexByKey.clear()
      for (let j = segmentStart; j <= i; j++) {
        firstIndexByKey.set(widePolylinePointKey(points[j]), j)
      }
      continue
    }
    firstIndexByKey.set(key, i)
  }

  const tail = points.slice(segmentStart)
  if (tail.length >= 2) {
    subpaths.push(tail)
  }

  return subpaths.length > 0 ? subpaths : [points]
}

function widePolylinePointKey(point: WidePolylinePoint) {
  return `${point.x.toFixed(4)}:${point.y.toFixed(4)}`
}

/**
 * Validates that two offset loops form a stroke ring with positive thickness.
 *
 * Large building outlines have inner/outer area ratios near 1.0; an earlier
 * `inner/outer <= 0.75` gate rejected those thin rings and forced the open-band
 * quad path, which then dropped segments under area hierarchy nesting.
 */
function isValidWidePolylineRing(outerArea: number, innerArea: number) {
  const outer = Math.max(outerArea, innerArea)
  const inner = Math.min(outerArea, innerArea)
  if (outer <= WIDTH_EPSILON) {
    return false
  }
  const ringArea = outer - inner
  return ringArea > WIDTH_EPSILON
}

/**
 * Returns true when an open polyline's endpoints are close enough to be treated
 * as a nearly-closed stirrup outline.
 */
function isNearlyClosedWidePolyline(centerline: WidePolylinePoint[]) {
  // A single segment (2 samples) is a stroke, never a stirrup ring — even when
  // length is comparable to width (valve triangles, arrowheads, etc.).
  if (centerline.length < 3) {
    return false
  }
  const first = centerline[0]
  const last = centerline[centerline.length - 1]
  const gap = Math.hypot(last.x - first.x, last.y - first.y)
  if (gap <= WIDTH_EPSILON) {
    return true
  }
  const maxWidth = Math.max(...centerline.map(point => point.width))
  if (maxWidth <= WIDTH_EPSILON) {
    return false
  }
  return gap <= maxWidth * 4
}

/**
 * Attempts to render an open wide polyline as a closed-offset ring. This matches
 * stirrup-like paths whose endpoints are separated by a small gap.
 */
function tryAddClosedOffsetWidePolylineRing(
  area: AcGeArea2d,
  centerline: WidePolylinePoint[]
) {
  const { left, right } = createWidePolylineBoundaries(centerline, true)
  const leftLoop = compactBoundaryLoop(left)
  const rightLoop = compactBoundaryLoop(right)
  if (!isRenderableLoop(leftLoop) || !isRenderableLoop(rightLoop)) {
    return false
  }

  const leftArea = Math.abs(calculateSignedArea(leftLoop))
  const rightArea = Math.abs(calculateSignedArea(rightLoop))
  if (!isValidWidePolylineRing(leftArea, rightArea)) {
    return false
  }

  const [outer, inner] =
    leftArea >= rightArea ? [leftLoop, rightLoop] : [rightLoop, leftLoop]
  area.add(new AcGePolyline2d(outer, true))
  area.add(new AcGePolyline2d(inner, true))
  return true
}

/**
 * Computes offset boundaries on the left and right sides of a sampled
 * centerline.
 *
 * @param centerline - Normalized centerline samples with local widths.
 * @param closed - Whether the polyline is topologically closed.
 * @returns Left and right boundary vertices.
 */
function createWidePolylineBoundaries(
  centerline: WidePolylinePoint[],
  closed: boolean
) {
  const left: (AcGePolyline2dVertex | null)[] = new Array(centerline.length)
  const right: (AcGePolyline2dVertex | null)[] = new Array(centerline.length)
  for (let i = 0; i < centerline.length; i++) {
    const point = centerline[i]
    const halfWidth = Math.max(0, point.width) / 2
    // Zero width: left/right meet on the centerline (triangle tip / taper end).
    // Returning null here drops the whole open-band segment in
    // addOpenWidePolylineBand (valve symbols, arrowheads, etc.).
    if (halfWidth <= WIDTH_EPSILON) {
      left[i] = { x: point.x, y: point.y }
      right[i] = { x: point.x, y: point.y }
      continue
    }
    const offset = computeOffsetDirection(centerline, i, closed)
    if (offset == null) {
      left[i] = null
      right[i] = null
      continue
    }
    left[i] = {
      x: point.x + offset.x * halfWidth,
      y: point.y + offset.y * halfWidth
    }
    right[i] = {
      x: point.x - offset.x * halfWidth,
      y: point.y - offset.y * halfWidth
    }
  }

  return { left, right }
}

/**
 * Adds one segment quad to an open wide-polyline band area.
 */
function addOpenWidePolylineSegmentQuad(
  area: AcGeArea2d,
  leftStart: AcGePolyline2dVertex,
  leftEnd: AcGePolyline2dVertex,
  rightEnd: AcGePolyline2dVertex,
  rightStart: AcGePolyline2dVertex
) {
  const quad = [leftStart, leftEnd, rightEnd, rightStart]
  if (!isRenderableLoop(quad)) {
    return false
  }
  area.add(new AcGePolyline2d(quad, true))
  return true
}

/**
 * Tessellates an open wide polyline into segment quads with flat end caps.
 */
function addOpenWidePolylineBand(
  area: AcGeArea2d,
  left: (AcGePolyline2dVertex | null)[],
  right: (AcGePolyline2dVertex | null)[]
) {
  let added = false
  for (let i = 0; i < left.length - 1; i++) {
    const leftStart = left[i]
    const leftEnd = left[i + 1]
    const rightStart = right[i]
    const rightEnd = right[i + 1]
    if (
      leftStart == null ||
      leftEnd == null ||
      rightStart == null ||
      rightEnd == null
    ) {
      continue
    }
    if (
      addOpenWidePolylineSegmentQuad(
        area,
        leftStart,
        leftEnd,
        rightEnd,
        rightStart
      )
    ) {
      added = true
    }
  }
  return added
}

function countBoundaryPoints(boundary: (AcGePolyline2dVertex | null)[]) {
  return boundary.reduce(
    (count, point) => (point == null ? count : count + 1),
    0
  )
}

function compactBoundaryLoop(boundary: (AcGePolyline2dVertex | null)[]) {
  return boundary.filter(
    (point): point is AcGePolyline2dVertex => point != null
  )
}

/**
 * Removes redundant centerline samples and normalizes closed-end duplication.
 *
 * Adjacent points that are effectively identical (position and width within
 * epsilon) are collapsed. For closed polylines, a duplicated final point equal
 * to the first point is removed to avoid seam artifacts in offset generation.
 *
 * @param points - Raw sampled centerline points.
 * @param closed - Whether the source polyline is closed.
 * @returns A normalized centerline sample array.
 */
function normalizeCenterline(points: WidePolylinePoint[], closed: boolean) {
  const deduped: WidePolylinePoint[] = []
  points.forEach(point => {
    const last = deduped[deduped.length - 1]
    if (
      !last ||
      Math.abs(last.x - point.x) > WIDTH_EPSILON ||
      Math.abs(last.y - point.y) > WIDTH_EPSILON ||
      Math.abs(last.width - point.width) > WIDTH_EPSILON
    ) {
      deduped.push(point)
    }
  })

  if (closed && deduped.length > 1) {
    const first = deduped[0]
    const last = deduped[deduped.length - 1]
    if (
      Math.abs(first.x - last.x) <= WIDTH_EPSILON &&
      Math.abs(first.y - last.y) <= WIDTH_EPSILON
    ) {
      deduped.pop()
    }
  }
  return deduped
}

/**
 * Computes the lateral offset direction at a centerline point.
 *
 * The direction is based on adjacent segment directions:
 * - Endpoints of open polylines reuse the only available segment direction.
 * - Interior points use a mitered join derived from neighboring left normals.
 * - Miter length is clamped by `MITER_LIMIT` to avoid excessive spikes.
 *
 * @param points - Normalized centerline samples.
 * @param index - Current sample index.
 * @param closed - Whether the polyline is closed.
 * @returns Scaled left-side offset direction, or `null` when direction cannot be
 * determined (for example, fully degenerate local geometry).
 */
function computeOffsetDirection(
  points: WidePolylinePoint[],
  index: number,
  closed: boolean
) {
  const count = points.length
  const point = points[index]
  const prev = points[(index - 1 + count) % count]
  const next = points[(index + 1) % count]
  let prevDir = normalizeDirection(point.x - prev.x, point.y - prev.y)
  let nextDir = normalizeDirection(next.x - point.x, next.y - point.y)

  if (!closed) {
    if (index === 0) prevDir = nextDir
    if (index === count - 1) nextDir = prevDir
  }

  if (prevDir == null && nextDir == null) return null
  if (prevDir == null) return leftNormal(nextDir!)
  if (nextDir == null) return leftNormal(prevDir)

  const prevNormal = leftNormal(prevDir)
  const nextNormal = leftNormal(nextDir)
  const sumX = prevNormal.x + nextNormal.x
  const sumY = prevNormal.y + nextNormal.y
  const sumLength = Math.hypot(sumX, sumY)
  if (sumLength <= WIDTH_EPSILON) {
    return nextNormal
  }

  const miter = { x: sumX / sumLength, y: sumY / sumLength }
  const projection = Math.abs(miter.x * nextNormal.x + miter.y * nextNormal.y)
  const scale =
    projection <= WIDTH_EPSILON
      ? MITER_LIMIT
      : Math.min(1 / projection, MITER_LIMIT)
  return { x: miter.x * scale, y: miter.y * scale }
}

/**
 * Converts a vector into a unit direction.
 *
 * @param dx - X component of the vector.
 * @param dy - Y component of the vector.
 * @returns A normalized vector, or `null` when the input length is too small.
 */
function normalizeDirection(dx: number, dy: number) {
  const length = Math.hypot(dx, dy)
  if (length <= WIDTH_EPSILON) return null
  return { x: dx / length, y: dy / length }
}

/**
 * Computes the left-hand normal of a 2D unit direction.
 *
 * @param direction - Input direction vector.
 * @returns A 90-degree counterclockwise normal.
 */
function leftNormal(direction: { x: number; y: number }) {
  return { x: -direction.y, y: direction.x }
}

/**
 * Calculates signed polygon area using the shoelace formula.
 *
 * Positive sign indicates counterclockwise winding, negative indicates
 * clockwise winding.
 *
 * @param points - Polygon vertices in order.
 * @returns Signed area value.
 */
function calculateSignedArea(points: AcGePolyline2dVertex[]) {
  let area = 0
  const count = points.length
  for (let i = 0; i < count; i++) {
    const p1 = points[i]
    const p2 = points[(i + 1) % count]
    area += p1.x * p2.y - p2.x * p1.y
  }
  return area / 2
}

/**
 * Checks whether a loop can represent a non-degenerate filled polygon.
 *
 * @param points - Loop vertices in order.
 * @returns `true` when the loop encloses non-zero area.
 */
function isRenderableLoop(points: AcGePolyline2dVertex[]) {
  return (
    points.length >= 3 && Math.abs(calculateSignedArea(points)) > WIDTH_EPSILON
  )
}

/**
 * Performs linear interpolation between two scalar values.
 *
 * @param start - Start value at `t = 0`.
 * @param end - End value at `t = 1`.
 * @param t - Interpolation factor in `[0, 1]` (not clamped by this function).
 * @returns Interpolated value.
 */
function lerp(start: number, end: number, t: number) {
  return start + (end - start) * t
}
