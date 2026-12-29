import {
  AcGeBox3d,
  AcGeIntersectPrimitive,
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import { AcGiRenderer } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbOsnapMode } from '../misc/AcDbOsnapMode.js'
import { acdbResolveMeshDisplay } from '../misc/AcDbVisualStyleDisplay.js'
import { AcDbCurve } from './AcDbCurve.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'
import { acdbPointArrayProperty } from './AcDbEntityPropertyHelpers.js'
import { AcDbFace } from './AcDbFace.js'
import {
  acdbForEachGripIndex,
  acdbMoveStretchPointsViaGrips
} from './AcDbGripHelpers.js'
import { acdbIntersectPrimitivesFromPointPath } from './AcDbIntersectHelpers.js'
import { AcDbLine } from './AcDbLine.js'
import { AcDbPoint } from './AcDbPoint.js'
import { acdbOffsetVertexPathAsPolyline, AcDbPolyline } from './AcDbPolyline.js'

/**
 * Represents a polyface mesh vertex in AutoCAD.
 */
export class AcDbPolyFaceMeshVertex {
  /** The 3D position of the vertex */
  position: AcGePoint3d

  /**
   * Creates a new polyface mesh vertex.
   * @param position The 3D position of the vertex
   */
  constructor(position: AcGePoint3dLike) {
    this.position = new AcGePoint3d(position.x, position.y, position.z || 0)
  }
}

/**
 * Represents a polyface mesh face in AutoCAD.
 */
export class AcDbPolyFaceMeshFace {
  /** The vertex indices for the face */
  vertexIndices: number[]

  /**
   * Creates a new polyface mesh face.
   * @param vertexIndices The vertex indices for the face
   */
  constructor(vertexIndices: number[]) {
    this.vertexIndices = vertexIndices
  }
}

/**
 * Represents a polyface mesh entity in AutoCAD.
 */
export class AcDbPolyFaceMesh extends AcDbCurve {
  /** The entity type name */
  static override typeName: string = 'PolyFaceMesh'

  override get dxfTypeName() {
    return 'POLYLINE'
  }

  /** The vertices of the mesh */
  private _vertices: AcDbPolyFaceMeshVertex[]
  /** The faces of the mesh */
  private _faces: AcDbPolyFaceMeshFace[]

  /**
   * Creates a new polyface mesh entity.
   * @param vertices The vertices of the mesh
   * @param faces The faces of the mesh
   */
  constructor(vertices: AcGePoint3dLike[], faces: number[][]) {
    super()
    this._vertices = vertices.map(v => new AcDbPolyFaceMeshVertex(v))
    this._faces = faces.map(f => new AcDbPolyFaceMeshFace(f))
  }

  /**
   * Gets the number of vertices in the mesh.
   */
  get numberOfVertices(): number {
    return this._vertices.length
  }

  /**
   * Gets the number of faces in the mesh.
   */
  get numberOfFaces(): number {
    return this._faces.length
  }

  /**
   * Gets whether this mesh is closed.
   */
  get closed(): boolean {
    return false
  }

  /** @inheritdoc */
  get area(): number {
    return 0
  }

  /**
   * Sets whether this mesh is closed.
   */
  set closed(_value: boolean) {
    // Polyface mesh doesn't support closed property
  }

  /**
   * Gets the vertex at the specified index.
   * @param index The index of the vertex
   */
  getVertexAt(index: number): AcDbPolyFaceMeshVertex {
    if (index < 0 || index >= this._vertices.length) {
      throw new Error('Vertex index out of bounds')
    }
    return this._vertices[index]
  }

  /**
   * Gets the face at the specified index.
   * @param index The index of the face
   */
  getFaceAt(index: number): AcDbPolyFaceMeshFace {
    if (index < 0 || index >= this._faces.length) {
      throw new Error('Face index out of bounds')
    }
    return this._faces[index]
  }

  /**
   * Gets the geometric extents (bounding box) of this mesh.
   */
  get geometricExtents(): AcGeBox3d {
    if (this._vertices.length === 0) {
      return new AcGeBox3d(new AcGePoint3d(0, 0, 0), new AcGePoint3d(0, 0, 0))
    }

    let minX = Number.MAX_VALUE
    let minY = Number.MAX_VALUE
    let minZ = Number.MAX_VALUE
    let maxX = -Number.MAX_VALUE
    let maxY = -Number.MAX_VALUE
    let maxZ = -Number.MAX_VALUE

    this._vertices.forEach(vertex => {
      minX = Math.min(minX, vertex.position.x)
      minY = Math.min(minY, vertex.position.y)
      minZ = Math.min(minZ, vertex.position.z)
      maxX = Math.max(maxX, vertex.position.x)
      maxY = Math.max(maxY, vertex.position.y)
      maxZ = Math.max(maxZ, vertex.position.z)
    })

    return new AcGeBox3d(
      new AcGePoint3d(minX, minY, minZ),
      new AcGePoint3d(maxX, maxY, maxZ)
    )
  }

  /** @inheritdoc */
  override subGetIntersectCurves(): AcGeIntersectPrimitive[] {
    const primitives: AcGeIntersectPrimitive[] = []
    this._faces.forEach(face => {
      const faceVertices: AcGePoint3d[] = []
      face.vertexIndices.forEach(index => {
        const absIndex = Math.abs(index) - 1
        if (absIndex >= 0 && absIndex < this._vertices.length) {
          faceVertices.push(this._vertices[absIndex].position)
        }
      })
      if (faceVertices.length >= 2) {
        primitives.push(
          ...acdbIntersectPrimitivesFromPointPath(faceVertices, true)
        )
      }
    })
    return primitives
  }

  /**
   * Gets the grip points for this mesh.
   */
  subGetGripPoints() {
    const gripPoints = new Array<AcGePoint3d>()
    this._vertices.forEach(vertex => {
      gripPoints.push(vertex.position)
    })
    return gripPoints
  }

  /** @inheritdoc */
  subMoveGripPointsAt(indices: number[], offset: AcGeVector3dLike) {
    acdbForEachGripIndex(indices, index => {
      const vertex = this._vertices[index]
      if (vertex) {
        vertex.position.add(offset)
      }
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
   * Gets the object snap points for this mesh.
   */
  subGetOsnapPoints(
    osnapMode: AcDbOsnapMode,
    _pickPoint: AcGePoint3dLike,
    _lastPoint: AcGePoint3dLike,
    snapPoints: AcGePoint3dLike[]
  ) {
    switch (osnapMode) {
      case AcDbOsnapMode.EndPoint:
        this._vertices.forEach(vertex => {
          snapPoints.push(vertex.position)
        })
        break
      default:
        break
    }
  }

  /**
   * Transforms this polyface mesh by the specified matrix.
   */
  transformBy(matrix: AcGeMatrix3d) {
    this._vertices.forEach(vertex => {
      vertex.position.applyMatrix4(matrix)
    })
    return this
  }

  /**
   * Explodes this polyface mesh like AutoCAD EXPLODE: every face with three
   * or four vertices becomes an {@link AcDbFace} (3D face), keeping the
   * invisible edges marked by negative vertex indices; a face with two
   * vertices becomes an {@link AcDbLine} and one with a single vertex an
   * {@link AcDbPoint}.
   */
  protected override subExplode(): AcDbEntity[] {
    const parts: AcDbEntity[] = []
    for (const face of this._faces) {
      const corners: { position: AcGePoint3d; visible: boolean }[] = []
      for (const index of face.vertexIndices) {
        const vertex = this._vertices[Math.abs(index) - 1]
        if (index === 0 || !vertex) continue
        corners.push({ position: vertex.position, visible: index > 0 })
      }
      if (corners.length >= 3) {
        const solid = new AcDbFace()
        for (let i = 0; i < 4; i++) {
          solid.setVertexAt(
            i,
            corners[Math.min(i, corners.length - 1)].position
          )
        }
        corners.slice(0, 4).forEach((corner, i) => {
          if (!corner.visible) solid.makeEdgeInvisibleAt(i)
        })
        // A triangle repeats its third vertex as the fourth one, so its
        // closing edge (third vertex back to the first) is 3DFACE edge 3,
        // while edge 2 has zero length.
        if (corners.length === 3 && !corners[2].visible) {
          solid.makeEdgeInvisibleAt(3)
        }
        parts.push(solid)
      } else if (corners.length === 2) {
        parts.push(new AcDbLine(corners[0].position, corners[1].position))
      } else if (corners.length === 1) {
        const point = new AcDbPoint()
        point.position = corners[0].position
        parts.push(point)
      }
    }
    return parts.map(part => part.setPropertiesFrom(this))
  }

  /**
   * Returns the full property definition for this mesh entity.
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
              3,
              () => this._vertices.map(vertex => vertex.position),
              points => {
                if (points.length !== this._vertices.length) return
                points.forEach((point, index) =>
                  this._vertices[index].position.copy(point)
                )
              }
            ),
            {
              name: 'faces',
              type: 'array',
              editable: false,
              itemSchema: {
                properties: [
                  {
                    name: 'vertexIndices',
                    type: 'array',
                    editable: false,
                    itemSchema: {
                      properties: [
                        {
                          name: 'index',
                          type: 'int',
                          editable: false
                        }
                      ]
                    }
                  }
                ]
              },
              accessor: {
                get: () =>
                  this._faces.map(f => ({
                    vertexIndices: f.vertexIndices
                  }))
              }
            }
          ]
        }
      ]
    }
  }

  /**
   * Draws the mesh according to the active viewport visual style (or legacy
   * SHADEMODE `renderMode`). 2dWireframe / wireframe styles always use face
   * outlines; otherwise filled triangles when the renderer supports
   * {@link AcGiRenderer.triangleMesh}.
   *
   * @param renderer - The renderer to use for drawing.
   * @returns The rendered entity.
   */
  subWorldDraw(renderer: AcGiRenderer) {
    const display = acdbResolveMeshDisplay(renderer)
    if (display.kind !== 'wireframe' && renderer.triangleMesh) {
      const triangles = this.triangulateFaces()
      if (triangles.length > 0) {
        const positions = new Float64Array(this._vertices.length * 3)
        this._vertices.forEach((vertex, i) => {
          // Faces that use a non-finite vertex are not triangulated, and the
          // renderer rejects non-finite positions, so store 0 instead.
          if (!AcDbPolyFaceMesh.isFinitePoint(vertex.position)) return
          positions[i * 3] = vertex.position.x
          positions[i * 3 + 1] = vertex.position.y
          positions[i * 3 + 2] = vertex.position.z
        })
        const mesh = renderer.triangleMesh(
          positions,
          Uint32Array.from(triangles)
        )
        if (display.kind === 'shadedWithEdges') {
          return renderer.group([mesh, this.drawOutlines(renderer)])
        }
        return mesh
      }
    }

    return this.drawOutlines(renderer)
  }

  /** Face outlines used by wireframe and shaded-with-edges display. */
  private drawOutlines(renderer: AcGiRenderer) {
    const lines: AcGePoint3d[] = []

    this._faces.forEach(face => {
      const corners: { position: AcGePoint3d; visible: boolean }[] = []
      face.vertexIndices.forEach(index => {
        // Face indices are signed and 1-based; a negative index hides the
        // edge that starts at that vertex.
        const absIndex = Math.abs(index) - 1
        if (absIndex >= 0 && absIndex < this._vertices.length) {
          corners.push({
            position: this._vertices[absIndex].position,
            visible: index > 0
          })
        }
      })

      if (corners.length >= 3) {
        for (let i = 0; i < corners.length; i++) {
          if (!corners[i]!.visible) continue
          lines.push(corners[i]!.position)
          lines.push(corners[(i + 1) % corners.length]!.position)
        }
      }
    })

    return renderer.lines(lines)
  }

  private static isFinitePoint(p: AcGePoint3d) {
    return Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)
  }

  /**
   * Fan-triangulates every face into 0-based vertex index triples. Face indices
   * are signed and 1-based; the sign only marks an invisible edge, so it is
   * ignored here, as are unused (0), out-of-range and non-finite vertices.
   * Faces are assumed to be planar and convex, as the polyface format requires.
   */
  private triangulateFaces(): number[] {
    const triangles: number[] = []
    this._faces.forEach(face => {
      const ids: number[] = []
      face.vertexIndices.forEach(index => {
        const id = Math.abs(index) - 1
        if (
          id >= 0 &&
          id < this._vertices.length &&
          AcDbPolyFaceMesh.isFinitePoint(this._vertices[id].position)
        ) {
          ids.push(id)
        }
      })
      for (let i = 1; i + 1 < ids.length; i++) {
        triangles.push(ids[0], ids[i], ids[i + 1])
      }
    })
    return triangles
  }

  /**
   * Writes DXF fields for this object.
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbPolyFaceMesh')

    const flag = 64 // Polyface mesh flag

    filer.writeInt16(66, 1) // Has vertices
    filer.writeInt16(70, flag)
    filer.writeInt16(71, this.numberOfVertices) // Polygon mesh M (vertex count)
    filer.writeInt16(72, this.numberOfFaces) // Polygon mesh N (face count)

    return this
  }

  /**
   * Writes this object to the DXF output.
   */
  override dxfOut(filer: AcDbDxfFiler, allXdata = false) {
    super.dxfOut(filer, allXdata)

    // Write vertices
    for (let i = 0; i < this.numberOfVertices; i++) {
      const vertex = this.getVertexAt(i)
      filer.writeStart('VERTEX')
      filer.writeHandle(5, this.database.generateHandle())
      filer.writeObjectId(330, this.objectId)
      filer.writeSubclassMarker('AcDbEntity')
      filer.writeSubclassMarker('AcDbVertex')
      filer.writeSubclassMarker('AcDbPolyFaceMeshVertex')
      filer.writePoint3d(10, vertex.position)
      filer.writeInt16(70, 192) // Polyface mesh vertex (64) + polyface (128)
    }

    // Write faces
    for (let i = 0; i < this.numberOfFaces; i++) {
      const face = this.getFaceAt(i)
      filer.writeStart('VERTEX')
      filer.writeHandle(5, this.database.generateHandle())
      filer.writeObjectId(330, this.objectId)
      filer.writeSubclassMarker('AcDbEntity')
      filer.writeSubclassMarker('AcDbVertex')
      filer.writeSubclassMarker('AcDbFaceRecord')
      filer.writePoint3d(10, { x: 0, y: 0, z: 0 })
      filer.writeInt16(70, 128) // Polyface mesh face record flag

      // A face record holds at most four signed 1-based indices in groups
      // 71-74; a negative index hides the edge that starts at that vertex
      face.vertexIndices.slice(0, 4).forEach((index, j) => {
        filer.writeInt16(71 + j, index)
      })
    }

    filer.writeStart('SEQEND')
    filer.writeHandle(5, this.database.generateHandle())
    filer.writeObjectId(330, this.objectId)
    filer.writeSubclassMarker('AcDbEntity')
    return this
  }

  /**
   * {@inheritDoc AcDbCurve.getOffsetCurves}
   *
   * Offsets the XY boundary of the largest face in the mesh as a closed
   * {@link AcDbPolyline}. When no face records exist, falls back to all mesh vertices
   * in storage order.
   */
  override getOffsetCurves(offsetDist: number): AcDbCurve[] {
    const curve = this.createOffsetCurve(offsetDist)
    return curve ? [curve] : []
  }

  /**
   * {@inheritDoc AcDbCurve.getOffsetSideAtPoint}
   *
   * Side test uses the same largest-face boundary as {@link getOffsetCurves}.
   */
  override getOffsetSideAtPoint(point: AcGePoint3dLike): 1 | -1 {
    const path = this.collectLargestFaceBoundary2d()
    if (path.length < 2) return 1
    return AcDbPolyline.from2dPoints(path, true).getOffsetSideAtPoint(point)
  }

  /**
   * @param offsetDist - Signed offset distance in drawing units
   * @returns Offset polyline around the dominant face boundary, or `null` on failure
   */
  private createOffsetCurve(offsetDist: number): AcDbCurve | null {
    return acdbOffsetVertexPathAsPolyline(
      this.collectLargestFaceBoundary2d(),
      true,
      offsetDist
    )
  }

  /**
   * Selects the face with the most referenced vertices and returns its XY outline.
   *
   * Face vertex indices follow mesh face records; negative indices are ignored. If no
   * suitable face is found, every mesh vertex position is projected to XY in index order.
   *
   * @returns Closed or open 2D loop used for offset approximation
   */
  private collectLargestFaceBoundary2d(): AcGePoint2d[] {
    let bestIndices: number[] = []
    for (const face of this._faces) {
      // Indices are 1-based; convert to 0-based vertex positions
      const indices = face.vertexIndices
        .filter(index => index > 0 && index <= this._vertices.length)
        .map(index => index - 1)
      if (indices.length > bestIndices.length) {
        bestIndices = indices
      }
    }
    if (bestIndices.length < 2) {
      return this._vertices.map(
        vertex => new AcGePoint2d(vertex.position.x, vertex.position.y)
      )
    }
    return bestIndices.map(index => {
      const position = this.getVertexAt(index).position
      return new AcGePoint2d(position.x, position.y)
    })
  }
}
