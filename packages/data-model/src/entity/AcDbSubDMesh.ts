import {
  AcGeBox3d,
  AcGeIntersectPrimitive,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import { AcGiRenderer } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { acdbResolveMeshDisplay } from '../misc/AcDbVisualStyleDisplay.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'

/**
 * Represents a subdivision mesh (`MESH`, `AcDbSubDMesh`).
 *
 * Only the level-0 control mesh is kept: a vertex array plus a face list in
 * which every face is stored as its vertex count followed by that many vertex
 * indices. Faces with more than three vertices are fan-triangulated for
 * drawing; the subdivision level is preserved but not applied.
 */
export class AcDbSubDMesh extends AcDbEntity {
  /** The entity type name */
  static override typeName: string = 'SubDMesh'

  override get dxfTypeName() {
    return 'MESH'
  }

  private _vertices: Float64Array
  private _faces: Uint32Array
  private _subdivisionLevel: number

  /**
   * Creates a subdivision mesh.
   *
   * @param vertices - Flat array of control vertex x, y, z values.
   * @param faces - Face list: per face the vertex count, then its indices.
   * @param subdivisionLevel - Subdivision level (DXF group 91).
   */
  constructor(
    vertices: ArrayLike<number>,
    faces: ArrayLike<number>,
    subdivisionLevel = 0
  ) {
    super()
    this._vertices = Float64Array.from(vertices)
    this._faces = Uint32Array.from(faces)
    this._subdivisionLevel = subdivisionLevel
  }

  /** Number of control vertices. */
  get numberOfVertices(): number {
    return Math.floor(this._vertices.length / 3)
  }

  /** Number of faces in the control mesh. */
  get numberOfFaces(): number {
    let count = 0
    this.forEachFace(() => count++)
    return count
  }

  /** Subdivision level stored in the file. */
  get subdivisionLevel(): number {
    return this._subdivisionLevel
  }

  /** Flat array of control vertex x, y, z values. */
  get vertices(): Float64Array {
    return this._vertices
  }

  /** Face list: per face the vertex count, then its vertex indices. */
  get faces(): Uint32Array {
    return this._faces
  }

  get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [
        this.getGeneralProperties(),
        {
          groupName: 'mesh',
          properties: [
            {
              name: 'numberOfVertices',
              type: 'int',
              editable: false,
              accessor: { get: () => this.numberOfVertices }
            },
            {
              name: 'numberOfFaces',
              type: 'int',
              editable: false,
              accessor: { get: () => this.numberOfFaces }
            },
            {
              name: 'subdivisionLevel',
              type: 'int',
              editable: false,
              accessor: { get: () => this.subdivisionLevel }
            }
          ]
        }
      ]
    }
  }

  /** @inheritdoc */
  get geometricExtents(): AcGeBox3d {
    const count = this.numberOfVertices
    if (count === 0) {
      return new AcGeBox3d(new AcGePoint3d(0, 0, 0), new AcGePoint3d(0, 0, 0))
    }
    const points: AcGePoint3d[] = []
    for (let i = 0; i < count; i++) {
      points.push(
        new AcGePoint3d(
          this._vertices[i * 3]!,
          this._vertices[i * 3 + 1]!,
          this._vertices[i * 3 + 2]!
        )
      )
    }
    return new AcGeBox3d().setFromPoints(points)
  }

  /** @inheritdoc */
  override subGetIntersectCurves(): AcGeIntersectPrimitive[] {
    return []
  }

  /** AutoCAD STRETCH does not modify subdivision meshes. */
  override subGetStretchPoints() {
    return []
  }

  override subMoveStretchPointsAt(
    _indices: number[],
    _offset: AcGeVector3dLike
  ) {
    return this
  }

  /**
   * Transforms every control vertex by the specified matrix.
   *
   * @param matrix - 4×4 transformation matrix.
   * @returns This instance (for chaining).
   */
  transformBy(matrix: AcGeMatrix3d) {
    const point = new AcGePoint3d()
    for (let i = 0; i + 2 < this._vertices.length; i += 3) {
      point.set(
        this._vertices[i]!,
        this._vertices[i + 1]!,
        this._vertices[i + 2]!
      )
      point.applyMatrix4(matrix)
      this._vertices[i] = point.x
      this._vertices[i + 1] = point.y
      this._vertices[i + 2] = point.z
    }
    return this
  }

  /**
   * Draws the control mesh according to the active viewport visual style
   * (or legacy SHADEMODE `renderMode`). 2dWireframe / wireframe styles always
   * use face outlines; otherwise filled triangles when the renderer supports
   * {@link AcGiRenderer.triangleMesh}.
   *
   * @param renderer - The renderer to use for drawing.
   * @returns The rendered entity, or `undefined` when the mesh is empty.
   */
  subWorldDraw(renderer: AcGiRenderer) {
    const vertexCount = this.numberOfVertices
    const triangles: number[] = []
    const edges: number[] = []

    this.forEachFace(ids => {
      if (ids.length < 3 || ids.some(id => id >= vertexCount)) return
      for (let i = 1; i + 1 < ids.length; i++) {
        triangles.push(ids[0]!, ids[i]!, ids[i + 1]!)
      }
      for (let i = 0; i < ids.length; i++) {
        edges.push(ids[i]!, ids[(i + 1) % ids.length]!)
      }
    })
    if (triangles.length === 0) return undefined

    const display = acdbResolveMeshDisplay(renderer)
    if (display.kind !== 'wireframe' && renderer.triangleMesh) {
      const mesh = renderer.triangleMesh(
        this._vertices,
        Uint32Array.from(triangles)
      )
      if (display.kind === 'shadedWithEdges') {
        return renderer.group([mesh, this.drawEdges(renderer, edges)])
      }
      return mesh
    }
    return this.drawEdges(renderer, edges)
  }

  /**
   * Draws face outlines as independent line segments. `lines()` would draw a
   * connected strip, so segments are used instead. Edge endpoints are expanded
   * into chunked buffers because `lineSegments()` takes 16-bit indices.
   */
  private drawEdges(renderer: AcGiRenderer, edges: number[]) {
    const maxPointsPerChunk = 0xfffe
    const entities = []
    for (let start = 0; start < edges.length; start += maxPointsPerChunk) {
      const chunk = edges.slice(start, start + maxPointsPerChunk)
      const buffer = new Float32Array(chunk.length * 3)
      const indices = new Uint16Array(chunk.length)
      chunk.forEach((id, i) => {
        buffer[i * 3] = this._vertices[id * 3]!
        buffer[i * 3 + 1] = this._vertices[id * 3 + 1]!
        buffer[i * 3 + 2] = this._vertices[id * 3 + 2]!
        indices[i] = i
      })
      entities.push(renderer.lineSegments(buffer, 3, indices))
    }
    return entities.length === 1 ? entities[0] : renderer.group(entities)
  }

  /**
   * Reads DXF fields for this object.
   *
   * Group codes follow AutoCAD's MESH / `AcDbSubDMesh` layout: version (71),
   * blend crease (72), subdivision level (91), vertex count (92) + positions
   * (10/20/30), face-list size (93) + face items (90), then optional edges
   * (94 + 90 pairs), creases (95 + 140), and property overrides (trailing 90…).
   * Only the level-0 control mesh (vertices, faces, subdivision level) is
   * retained; edges, creases, and overrides are consumed and discarded.
   *
   * @param filer - DXF input reader.
   * @returns The instance (for chaining).
   */
  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbSubDMesh')

    let subdivisionLevel = 0
    const vertices: number[] = []
    const faces: number[] = []
    let pendingVertex: { x: number; y: number; z: number } | null = null

    // 90 is reused for face items, edge indices, and override data — advance
    // sections only on count codes 93/94/95, not on exhausted 90 counters.
    type Phase = 'header' | 'faces' | 'edges' | 'creases' | 'overrides'
    let phase: Phase = 'header'
    let faceItemsRemaining = 0
    let edgeItemsRemaining = 0
    let creaseItemsRemaining = 0

    const flushVertex = () => {
      if (pendingVertex) {
        vertices.push(pendingVertex.x, pendingVertex.y, pendingVertex.z)
        pendingVertex = null
      }
    }

    const countOrZero = (value: number) =>
      Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      const n = Number(item.value)
      switch (code) {
        case 71:
        case 72:
          // Version / blend-crease — not stored on the entity.
          break
        case 91:
          // Subdivision level in the header; later override blocks reuse 91.
          if (phase === 'header') subdivisionLevel = n
          break
        case 92:
          // Vertex count (header) or override property count — both ignored;
          // vertices are collected from 10/20/30.
          break
        case 10:
          if (phase !== 'header') break
          flushVertex()
          pendingVertex = { x: n, y: 0, z: 0 }
          break
        case 20:
          if (phase === 'header' && pendingVertex) pendingVertex.y = n
          break
        case 30:
          if (phase === 'header' && pendingVertex) pendingVertex.z = n
          break
        case 93: {
          flushVertex()
          faceItemsRemaining = countOrZero(n)
          phase = 'faces'
          break
        }
        case 94: {
          flushVertex()
          faceItemsRemaining = 0
          // Each edge is two vertex-index 90s.
          edgeItemsRemaining = countOrZero(n) * 2
          phase = 'edges'
          break
        }
        case 95: {
          flushVertex()
          edgeItemsRemaining = 0
          creaseItemsRemaining = countOrZero(n)
          phase = 'creases'
          break
        }
        case 90:
          if (phase === 'faces') {
            if (faceItemsRemaining > 0) {
              faces.push(Number.isFinite(n) ? Math.floor(n) : 0)
              faceItemsRemaining--
            }
            // Extra 90s before 94 are ignored; do not jump to overrides.
          } else if (phase === 'edges') {
            if (edgeItemsRemaining > 0) edgeItemsRemaining--
          } else if (phase === 'creases' && creaseItemsRemaining === 0) {
            // First 90 after creases = override sub-entity count.
            phase = 'overrides'
          }
          // Override payload and any other stray 90s are discarded.
          break
        case 140:
          if (phase === 'creases' && creaseItemsRemaining > 0) {
            creaseItemsRemaining--
          }
          break
        default:
          break
      }
    }
    flushVertex()

    this._vertices = Float64Array.from(vertices)
    this._faces = Uint32Array.from(faces)
    this._subdivisionLevel = subdivisionLevel
    return this
  }

  /**
   * Writes DXF fields for this object.
   *
   * @param filer - DXF output writer.
   * @returns The instance (for chaining).
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbSubDMesh')
    filer.writeInt16(71, 2)
    filer.writeInt16(72, 0)
    filer.writeInt32(91, this._subdivisionLevel)
    filer.writeInt32(92, this.numberOfVertices)
    for (let i = 0; i < this.numberOfVertices; i++) {
      filer.writePoint3d(10, {
        x: this._vertices[i * 3]!,
        y: this._vertices[i * 3 + 1]!,
        z: this._vertices[i * 3 + 2]!
      })
    }
    filer.writeInt32(93, this._faces.length)
    for (const item of this._faces) {
      filer.writeInt32(90, item)
    }
    filer.writeInt32(94, 0)
    filer.writeInt32(95, 0)
    filer.writeInt32(90, 0)
    return this
  }

  private forEachFace(visit: (ids: number[]) => void) {
    let i = 0
    while (i < this._faces.length) {
      const size = this._faces[i]!
      if (i + 1 + size > this._faces.length) return
      visit(Array.from(this._faces.subarray(i + 1, i + 1 + size)))
      i += size + 1
    }
  }
}
