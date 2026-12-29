import {
  AcGeBox3d,
  AcGeIntersectPrimitive,
  AcGeLine3d,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import { AcGiRenderer } from '@mlightcad/graphic-interface'

import {
  acdbAcisApplyRigidTransformToSab,
  AcDbAcisSabTransformError
} from '../acis/AcDbAcisSabTransformWriter.js'
import type {
  AcDbAcisMesh,
  AcDbAcisModel,
  AcDbAcisVec3
} from '../acis/index.js'
import {
  acdbAcisApplyRigidTransformToSat,
  acdbAcisSatModelSpaceTransform,
  AcDbAcisSatTransformError,
  acdbAcisTransformIsIdentity,
  acdbAcisTransformPoint,
  acdbAcisWireframeSegmentsFromGeometry,
  acdbAcisWireframeSegmentsFromSab,
  acdbAcisWireframeSegmentsFromSatText,
  acdbDecodeAcisModel,
  acdbDecryptAcisData,
  acdbExtractAcisGeometry,
  acdbFindAcisSabSignatureOffset,
  acdbIsAcisSabDataEndMarker,
  acdbIsEncryptedAcisData,
  acdbTessellateAcisGeometry
} from '../acis/index.js'
import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type { AcDbIdMapping } from '../base/AcDbIdMapping.js'
import { AcDbDwgVersion } from '../database/AcDbDwgVersion.js'
import { acdbResolveMeshDisplay } from '../misc/AcDbVisualStyleDisplay.js'
import { AcDbEntity } from './AcDbEntity.js'
import { AcDbEntityProperties } from './AcDbEntityProperties.js'

/**
 * Construction options for ACIS modeler geometry supplied as binary SAB
 * and/or plain SAT/ASM text rather than a single string argument.
 */
export interface AcDb3dSolidOptions {
  /** Binary SAB payload from ACDSDATA or inline modeler geometry. */
  sabBytes?: Uint8Array
  /** Plain SAT/ASM text from inline groups 1/3 or ACSH BREP. */
  satText?: string
  /** Legacy alias for {@link satText}. */
  acisData?: string
  /** DXF group 70 ACIS version number, when present. */
  version?: number
}

/**
 * Matches classic SAT `point` records (`point $-1 x y z`) and ASM-style records
 * with additional pointer fields (`point $-1 -1 $-1 x y z`).
 */
const ACIS_POINT_RECORD =
  /\bpoint\s+(?:\$-?\d+\s+){1,4}([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g

/** Splits SAT text into individual `#`-delimited entity records. */
function splitAcisRecords(acisData: string): string[] {
  return acisData
    .split('#')
    .map(record => record.trim())
    .filter(record => record.length > 0)
}

/**
 * Reads numeric tokens from one SAT record, skipping pointer and sentinel tokens.
 *
 * @param record - One SAT entity record line.
 * @param skip - Number of leading tokens to skip before scanning (default 1).
 */
function readNumericTokens(record: string, skip = 1): number[] {
  const parts = record.split(/\s+/)
  const values: number[] = []
  for (let i = skip; i < parts.length; i++) {
    const token = parts[i]!
    if (token.startsWith('$') || token === 'I' || token === 'F') {
      continue
    }
    const value = Number.parseFloat(token)
    if (Number.isFinite(value)) {
      values.push(value)
    }
  }
  return values
}

/**
 * Extracts every vertex position referenced by `point` records in an ACIS
 * SAT text stream.
 *
 * @param acisData - Raw ACIS SAT text (the concatenated group 1/3 lines of a
 * DXF `3DSOLID`/`REGION`/`BODY` entity).
 * @returns Every point found, in file order. Empty when `acisData` doesn't
 * contain any recognizable `point` records.
 */
function extractAcisPointCloud(acisData: string): AcGePoint3d[] {
  const points: AcGePoint3d[] = []
  for (const match of acisData.matchAll(ACIS_POINT_RECORD)) {
    const x = Number.parseFloat(match[1]!)
    const y = Number.parseFloat(match[2]!)
    const z = Number.parseFloat(match[3]!)
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      points.push(new AcGePoint3d(x, y, z))
    }
  }

  if (points.length === 0) {
    for (const record of splitAcisRecords(acisData)) {
      if (!record.startsWith('point ')) {
        continue
      }
      const values = readNumericTokens(record)
      if (values.length >= 3) {
        const x = values[values.length - 3]!
        const y = values[values.length - 2]!
        const z = values[values.length - 1]!
        points.push(new AcGePoint3d(x, y, z))
      }
    }
  }

  // Point records are body-local; apply the shared body transform so REGION /
  // 3DSOLID extents match sibling 2D entities when the SAT wireframe path
  // produced no segments.
  if (points.length === 0 || !acisData) {
    return points
  }
  const transform = acdbAcisSatModelSpaceTransform(acisData)
  if (acdbAcisTransformIsIdentity(transform)) {
    return points
  }
  return points.map(point => {
    const mapped = acdbAcisTransformPoint(
      [point.x, point.y, point.z],
      transform
    )
    return new AcGePoint3d(mapped[0], mapped[1], mapped[2])
  })
}

/** Collects unique segment endpoints from a wireframe buffer (`[x,y,z,...]`). */
function pointsFromWireframe(wireframe: Float32Array): AcGePoint3d[] {
  const points: AcGePoint3d[] = []
  for (let i = 0; i < wireframe.length; i += 3) {
    const x = wireframe[i]!
    const y = wireframe[i + 1]!
    const z = wireframe[i + 2]!
    points.push(new AcGePoint3d(x, y, z))
  }
  return points
}

/**
 * Normalizes constructor input into SAB bytes, SAT text, and version fields.
 *
 * @param input - Raw SAT string or {@link AcDb3dSolidOptions}.
 * @param version - DXF group 70 version used when `input` is a string.
 */
function resolveSolidPayload(
  input: string | AcDb3dSolidOptions,
  version?: number
): {
  sabBytes?: Uint8Array
  satText: string
  version?: number
} {
  if (typeof input === 'string') {
    return { satText: input, version }
  }
  return {
    sabBytes: input.sabBytes,
    satText: input.satText ?? input.acisData ?? '',
    version: input.version ?? version
  }
}

/**
 * Shared ACIS/ASM geometry for 3D solids and regions.
 * @internal
 */
export abstract class AcDbModelerGeometry extends AcDbEntity {
  /** Raw ACIS SAT text preserved for DXF round-trip and future B-rep parsing. */
  private _acisData: string
  /** Binary SAB/ASM payload from ACDSDATA, when present. */
  private _sabBytes?: Uint8Array
  /** DXF group 70 ACIS version number, when present. */
  private _version?: number
  /** Soft-pointer to ACSH history object (DXF group 350). */
  private _historyObjectSoftId?: string
  /** Revision GUID for the modeler geometry, when present (DXF group 2). */
  private _guid?: string
  /** Whether the ASM/ACIS payload uses SAT text caching (DXF group 290). */
  private _satCache?: boolean
  /** Vertex positions used for extents and fallback bounding-box rendering. */
  private _points: AcGePoint3d[] = []
  /** Line-segment endpoint pairs for wireframe rendering (`[x,y,z,...]`). */
  private _wireframe: Float32Array = new Float32Array(0)
  /** Complete supported SAB face tessellation, when available. */
  private _mesh?: AcDbAcisMesh
  /**
   * Motion applied by {@link transformBy} since the payload was set. The
   * rendered geometry has it; the ACIS payload does not until it is written
   * or the motion is materialized (see {@link clone}).
   *
   * {@link AcDbObject.clone} snapshot-copies this matrix; {@link clone}
   * then tries to bake rigid SAT motions into `_acisData` so copies do not
   * depend on the field remaining set.
   */
  private _pendingTransform?: AcGeMatrix3d

  /**
   * Creates modeler geometry from raw ACIS data.
   *
   * @param acisData - Raw ACIS SAT text (group 1/3 lines).
   * @param version - DXF group 70 ACIS version number, when present.
   */
  constructor(acisData: string, version?: number)
  /**
   * Creates modeler geometry from binary SAB and/or SAT text payloads.
   *
   * @param options - Construction options with optional SAB bytes and SAT text.
   */
  constructor(options: AcDb3dSolidOptions)
  constructor(
    acisDataOrOptions: string | AcDb3dSolidOptions,
    version?: number
  ) {
    super()
    const payload = resolveSolidPayload(acisDataOrOptions, version)
    this._acisData = payload.satText
    this._sabBytes = payload.sabBytes
    this._version = payload.version
    this.rebuildGeometryCaches()
  }

  /**
   * Raw ACIS SAT text, preserved for future full B-rep parsing.
   */
  get acisData(): string {
    return this._acisData
  }

  /** DXF group 70 ACIS version number, when present. */
  get version(): number | undefined {
    return this._version
  }

  /**
   * Soft-pointer handle to `ACSH_HISTORY_CLASS` (DXF group 350), when present.
   * Resolved later when OBJECTS-section data is available.
   */
  get historyObjectSoftId(): string | undefined {
    return this._historyObjectSoftId
  }

  set historyObjectSoftId(value: string | undefined) {
    this._historyObjectSoftId = value
  }

  /**
   * Revision GUID for the modeler geometry, when present (DXF group 2).
   */
  get guid(): string | undefined {
    return this._guid
  }

  set guid(value: string | undefined) {
    this._guid = value
  }

  /**
   * Whether the ASM/ACIS payload uses SAT text caching (DXF group 290).
   */
  get satCache(): boolean | undefined {
    return this._satCache
  }

  set satCache(value: boolean | undefined) {
    this._satCache = value
  }

  /**
   * Replaces the SAT/ACIS payload and rebuilds wireframe / point caches.
   * Used by DXF import after constructing an empty entity.
   */
  setAcisData(satText: string, version?: number) {
    this._acisData = satText ?? ''
    if (version != null) {
      this._version = version
    }
    this.rebuildGeometryCaches()
  }

  /**
   * Attaches binary SAB/ASM bytes (typically from ACDSDATA) and rebuilds
   * wireframe / point caches. Preferred over SAT text when both are present.
   *
   * @param sabBytes - Raw ASM_Data payload for this entity.
   */
  setSabBytes(sabBytes: Uint8Array | undefined) {
    this._sabBytes = sabBytes && sabBytes.length > 0 ? sabBytes : undefined
    this.rebuildGeometryCaches()
  }

  /** Binary SAB/ASM payload attached via ACDSDATA or construction options. */
  get sabBytes(): Uint8Array | undefined {
    return this._sabBytes
  }

  /**
   * Rebuilds geometry caches from SAB bytes (preferred) or SAT text.
   */
  private rebuildGeometryCaches() {
    this._pendingTransform = undefined
    let wireframe = new Float32Array(0)
    let mesh: AcDbAcisMesh | undefined
    let model: AcDbAcisModel | null = null
    if (this._sabBytes && this._sabBytes.length > 0) {
      model = acdbDecodeAcisModel(this._sabBytes)
      if (model) {
        const geometry = acdbExtractAcisGeometry(model)
        wireframe = acdbAcisWireframeSegmentsFromGeometry(geometry, model)
        if (wireframe.length === 0) {
          wireframe =
            acdbAcisWireframeSegmentsFromSab(this._sabBytes) ??
            new Float32Array(0)
        }
        const candidate = acdbTessellateAcisGeometry(model)
        if (
          candidate.triangles.length > 0 &&
          candidate.diagnostics.length === 0
        ) {
          mesh = candidate
        }
      }
    }
    if (wireframe.length === 0 && this._acisData) {
      wireframe = acdbAcisWireframeSegmentsFromSatText(this._acisData)
    }
    if (model) {
      wireframe = this.augmentWireframeWithModel(wireframe, model)
    }
    this._wireframe = wireframe
    this._mesh = mesh
    const meshPoints =
      mesh?.triangles.flatMap(face =>
        face.positions.map(
          point => new AcGePoint3d(point[0], point[1], point[2])
        )
      ) ?? []
    this._points =
      wireframe.length > 0 || meshPoints.length > 0
        ? [...pointsFromWireframe(wireframe), ...meshPoints]
        : extractAcisPointCloud(this._acisData)
  }

  /**
   * Hook for subclasses (e.g. {@link AcDbSurface}) to append extra wireframe
   * such as U/V isolines after the shared edge extraction.
   *
   * @param wireframe - Edge wireframe already extracted from the model.
   * @param _model - Decoded ACIS model for the current SAB payload.
   * @returns Wireframe to cache (defaults to `wireframe` unchanged).
   */
  protected augmentWireframeWithModel(
    wireframe: Float32Array,
    _model: AcDbAcisModel
  ): Float32Array {
    return wireframe
  }

  /**
   * Re-runs geometry cache rebuild. Used when subclass display parameters
   * (surface isolines) change after the payload was set.
   */
  protected rebuildModelerGeometryCaches(): void {
    this.rebuildGeometryCaches()
  }

  /**
   * Whether mesh, wireframe or fallback point data could be extracted from
   * the supplied SAB/SAT payload.
   */
  get hasRenderableGeometry(): boolean {
    return (
      this._wireframe.length > 0 ||
      this._mesh !== undefined ||
      this._points.length > 0
    )
  }

  /**
   * Returns the full property definition for this modeler entity.
   */
  get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [
        this.getGeneralProperties(),
        {
          groupName: this.dxfTypeName === '3DSOLID' ? 'solid' : 'geometry',
          properties: [
            {
              name: 'version',
              type: 'int',
              editable: false,
              accessor: {
                get: () => this.version ?? 0
              }
            },
            {
              name: 'guid',
              type: 'string',
              editable: false,
              accessor: {
                get: () => this.guid ?? ''
              }
            },
            {
              name: 'historyObjectSoftId',
              type: 'string',
              editable: false,
              accessor: {
                get: () => this.historyObjectSoftId ?? ''
              }
            },
            {
              name: 'satCache',
              type: 'boolean',
              editable: false,
              accessor: {
                get: () => this.satCache ?? false
              }
            },
            {
              name: 'hasRenderableGeometry',
              type: 'boolean',
              editable: false,
              accessor: {
                get: () => this.hasRenderableGeometry
              }
            }
          ]
        }
      ]
    }
  }

  /** @inheritdoc */
  get geometricExtents(): AcGeBox3d {
    if (this._points.length === 0) {
      return new AcGeBox3d(new AcGePoint3d(0, 0, 0), new AcGePoint3d(0, 0, 0))
    }
    return new AcGeBox3d().setFromPoints(this._points)
  }

  /** @inheritdoc */
  override subGetIntersectCurves(): AcGeIntersectPrimitive[] {
    const primitives: AcGeIntersectPrimitive[] = []
    for (let i = 0; i + 5 < this._wireframe.length; i += 6) {
      primitives.push({
        kind: 'line',
        line: new AcGeLine3d(
          {
            x: this._wireframe[i]!,
            y: this._wireframe[i + 1]!,
            z: this._wireframe[i + 2]!
          },
          {
            x: this._wireframe[i + 3]!,
            y: this._wireframe[i + 4]!,
            z: this._wireframe[i + 5]!
          }
        ),
        extent: 'bounded',
        extendable: false
      })
    }
    return primitives
  }

  /**
   * AutoCAD STRETCH does not modify 3D solids.
   */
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
   * Transforms the extracted mesh, wireframe and point cloud by the specified matrix.
   *
   * The ACIS payload itself is left untouched until DXF export. Rigid
   * rotations and translations are composed into SAB or SAT body transforms
   * when the entity is written; other transformations make the DXF export
   * fail rather than write the original geometry.
   *
   * @param matrix - 4×4 transformation matrix.
   * @returns This instance (for chaining).
   */
  transformBy(matrix: AcGeMatrix3d) {
    if (!matrix.equals(AcGeMatrix3d.IDENTITY)) {
      this._pendingTransform = matrix
        .clone()
        .multiply(this._pendingTransform ?? AcGeMatrix3d.IDENTITY)
    }
    this._points.forEach(point => point.applyMatrix4(matrix))
    if (this._wireframe.length > 0) {
      const transformed = new Float32Array(this._wireframe.length)
      for (let i = 0; i < this._wireframe.length; i += 3) {
        const point = new AcGePoint3d(
          this._wireframe[i]!,
          this._wireframe[i + 1]!,
          this._wireframe[i + 2]!
        )
        point.applyMatrix4(matrix)
        transformed[i] = point.x
        transformed[i + 1] = point.y
        transformed[i + 2] = point.z
      }
      this._wireframe = transformed
    }
    if (this._mesh) {
      const transformPoint = (point: AcDbAcisVec3): AcDbAcisVec3 => {
        const transformed = new AcGePoint3d(
          point[0],
          point[1],
          point[2]
        ).applyMatrix4(matrix)
        return [transformed.x, transformed.y, transformed.z]
      }
      this._mesh = {
        faces: this._mesh.faces.map(face => face.map(transformPoint)),
        triangles: this._mesh.triangles.map(face => ({
          ...face,
          positions: face.positions.map(transformPoint)
        })),
        diagnostics: this._mesh.diagnostics
      }
    }
    return this
  }

  /**
   * Draws a complete supported mesh in shaded mode, decoded wireframe segments,
   * or a bounding box around extracted `point` records.
   *
   * @param renderer - The renderer to use for drawing.
   * @returns The rendered mesh or wireframe entity, or `undefined` when no geometry
   * could be extracted.
   */
  subWorldDraw(renderer: AcGiRenderer) {
    const display = acdbResolveMeshDisplay(renderer)
    if (this._mesh && renderer.triangleMesh && display.kind !== 'wireframe') {
      const positions: number[] = []
      const indices: number[] = []
      for (const face of this._mesh.triangles) {
        const baseIndex = positions.length / 3
        for (const point of face.positions) {
          positions.push(point[0], point[1], point[2])
        }
        for (const triangle of face.triangles) {
          indices.push(
            baseIndex + triangle[0],
            baseIndex + triangle[1],
            baseIndex + triangle[2]
          )
        }
      }
      const mesh = renderer.triangleMesh(
        new Float64Array(positions),
        new Uint32Array(indices)
      )
      if (display.kind === 'shadedWithEdges' && this._wireframe.length >= 6) {
        return renderer.group([mesh, this.drawWireframe(renderer)])
      }
      return mesh
    }
    if (this._wireframe.length >= 6) {
      return this.drawWireframe(renderer)
    }

    if (this._points.length === 0) {
      return undefined
    }

    const box = this.geometricExtents
    const min = box.min
    const max = box.max
    const corners = [
      new AcGePoint3d(min.x, min.y, min.z),
      new AcGePoint3d(max.x, min.y, min.z),
      new AcGePoint3d(max.x, max.y, min.z),
      new AcGePoint3d(min.x, max.y, min.z),
      new AcGePoint3d(min.x, min.y, max.z),
      new AcGePoint3d(max.x, min.y, max.z),
      new AcGePoint3d(max.x, max.y, max.z),
      new AcGePoint3d(min.x, max.y, max.z)
    ]
    const buffer = new Float32Array(corners.length * 3)
    corners.forEach((corner, i) => {
      buffer[i * 3] = corner.x
      buffer[i * 3 + 1] = corner.y
      buffer[i * 3 + 2] = corner.z
    })
    const indices = new Uint16Array([
      0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7
    ])
    return renderer.lineSegments(buffer, 3, indices)
  }

  /**
   * Decoded ACIS edge segments used by wireframe and shaded-with-edges.
   *
   * `lineSegments()` takes 16-bit indices, so large edge buffers are split
   * into even-sized chunks that keep each segment's two endpoints together.
   */
  private drawWireframe(renderer: AcGiRenderer) {
    const maxPointsPerChunk = 0xfffe
    const vertexCount = Math.floor(this._wireframe.length / 3)
    const entities = []
    for (let start = 0; start < vertexCount; start += maxPointsPerChunk) {
      const count = Math.min(maxPointsPerChunk, vertexCount - start)
      const buffer = this._wireframe.subarray(start * 3, (start + count) * 3)
      const indices = new Uint16Array(count)
      for (let i = 0; i < count; i++) {
        indices[i] = i
      }
      entities.push(renderer.lineSegments(buffer, 3, indices))
    }
    return entities.length === 1 ? entities[0] : renderer.group(entities)
  }

  /**
   * Translates the history object of a cloned modeler entity.
   *
   * @param idMap - Id mapping of the current clone operation.
   */
  override translateClonedReferences(idMap: AcDbIdMapping): void {
    super.translateClonedReferences(idMap)
    this._historyObjectSoftId = idMap.translateReferenceId(
      this._historyObjectSoftId
    )
  }

  /**
   * Clones this entity and bakes any rigid pending SAT motion into the
   * payload so the copy's {@link acisData} matches its geometry.
   *
   * Non-rigid motions and SAB-only payloads keep `_pendingTransform` so DXF
   * export can still reject or compose them later.
   */
  override clone(): this {
    const cloned = super.clone()
    cloned.materializePendingTransform()
    return cloned
  }

  /**
   * Writes a rigid `_pendingTransform` into the SAT text and clears it.
   *
   * Leaves the matrix in place when the payload cannot represent it (scale,
   * reflection, shear, SAB-only, unsupported SAT). Cached mesh/wireframe are
   * already transformed; when SAB bytes are also attached, caches are left
   * alone because {@link rebuildGeometryCaches} would prefer the still
   * untransformed SAB.
   */
  private materializePendingTransform(): void {
    const pending = this._pendingTransform
    if (!pending) return
    if ((this._sabBytes && !this._acisData) || !this._acisData) return
    try {
      this._acisData = acdbAcisApplyRigidTransformToSat(this._acisData, pending)
    } catch (error) {
      if (error instanceof AcDbAcisSatTransformError) return
      throw error
    }
    this._pendingTransform = undefined
    if (!this._sabBytes) {
      this.rebuildGeometryCaches()
    }
  }

  /**
   * Returns the SAT text with `matrix` composed into its body transforms.
   *
   * @throws When the payload is not SAT text or the transformation cannot be
   * represented safely.
   */
  private transformedSatForDxf(matrix: AcGeMatrix3d): string {
    const reason = (detail: string) =>
      new Error(
        `Cannot write transformed ${this.dxfTypeName} to DXF; ${detail}`
      )
    if (this._sabBytes && !this._acisData) {
      throw reason('the binary ACIS payload has not been transformed')
    }
    try {
      return acdbAcisApplyRigidTransformToSat(this._acisData, matrix)
    } catch (error) {
      if (error instanceof AcDbAcisSatTransformError) {
        throw reason(error.message)
      }
      throw error
    }
  }

  /**
   * Writes DXF fields for this object.
   *
   * @param filer - DXF output writer.
   * @returns The instance (for chaining).
   */
  override dxfOutFields(filer: AcDbDxfFiler) {
    let sabBytes = this._sabBytes
    let acisData = this._acisData
    if (this._pendingTransform) {
      if (this._sabBytes && !this._acisData) {
        try {
          sabBytes = acdbAcisApplyRigidTransformToSab(
            this._sabBytes,
            this._pendingTransform
          )
        } catch (error) {
          const detail =
            error instanceof AcDbAcisSabTransformError || error instanceof Error
              ? error.message
              : 'the SAB payload could not be transformed'
          throw new Error(
            `Cannot write transformed ${this.dxfTypeName} to DXF; ${detail}`
          )
        }
      } else {
        acisData = this.transformedSatForDxf(this._pendingTransform)
      }
    }
    if (sabBytes && !this._acisData) {
      // Match AcDbDxfFiler.capabilities: unset version means latest (AC1032).
      const versionValue = (filer.version ?? AcDbDwgVersion.latest).value
      if (!filer.acisDataRecords || versionValue < 31) {
        throw new Error(
          `Cannot write a SAB-only ${this.dxfTypeName} to DXF; SAT text is required`
        )
      }
      const model = acdbDecodeAcisModel(sabBytes)
      const lastNode = model?.nodes[model.nodes.length - 1]
      if (
        acdbFindAcisSabSignatureOffset(sabBytes) !== 0 ||
        !model?.bodies.length ||
        !lastNode ||
        !acdbIsAcisSabDataEndMarker(lastNode.type)
      ) {
        throw new Error(`Cannot write invalid SAB data for ${this.dxfTypeName}`)
      }
      filer.acisDataRecords.push({
        ownerId: this.objectId,
        bytes: sabBytes
      })
      super.dxfOutFields(filer)
      filer.writeSubclassMarker('AcDbModelerGeometry')
      if (this._version != null) filer.writeInt16(70, this._version)
      filer.writeInt16(290, this._satCache ? 1 : 0)
      filer.writeString(
        2,
        this._guid ?? '{00000000-0000-0000-0000-000000000000}'
      )
      if (this.dxfTypeName === '3DSOLID') {
        filer.writeSubclassMarker('AcDb3dSolid')
      }
      filer.writeObjectId(350, this._historyObjectSoftId)
      return this
    }
    if (
      [...acisData].some(
        char =>
          (char < ' ' || char > '~') &&
          char !== '\t' &&
          char !== '\n' &&
          char !== '\r'
      )
    ) {
      throw new Error(
        `Cannot write non-ASCII SAT data for ${this.dxfTypeName} to DXF`
      )
    }
    super.dxfOutFields(filer)
    // REGION/SURFACE share AcDbModelerGeometry; only 3DSOLID uses AcDb3dSolid.
    filer.writeSubclassMarker(
      this.dxfTypeName === '3DSOLID' ? 'AcDb3dSolid' : 'AcDbModelerGeometry'
    )
    if (this._version != null) {
      filer.writeInt16(70, this._version)
    }
    if (this._guid != null) {
      filer.writeString(2, this._guid)
    }
    if (this._satCache != null) {
      filer.writeInt16(290, this._satCache ? 1 : 0)
    }
    const maxChunkLength = 255
    const lines = acisData.split(/\r\n|\r|\n/)
    for (const satLine of lines) {
      let line = acdbDecryptAcisData(satLine)
      if (!filer.isBinaryDxf) {
        line = line.replace(/\^/g, '^ ')
      }
      while (line.length > maxChunkLength) {
        filer.writeString(3, line.slice(0, maxChunkLength))
        line = line.slice(maxChunkLength)
      }
      filer.writeString(1, line)
    }
    filer.writeObjectId(350, this._historyObjectSoftId)
    return this
  }

  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)

    // Modeler data can be followed by an entity-specific subclass marker.
    filer.atSubclassData('AcDbModelerGeometry')

    const lines: string[] = []
    let pending = ''
    let version = this._version

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.peekItem()
      if (!item) break
      const code = Number(item.code)

      if (code === 100) {
        filer.readItem()
        const marker = String(item.value)
        const entityMarker =
          this.dxfTypeName === 'REGION'
            ? 'AcDbRegion'
            : this.dxfTypeName === 'SURFACE'
              ? 'AcDbSurface'
              : 'AcDb3dSolid'
        if (marker === entityMarker) {
          continue
        }
        // Unknown subclass — push back and stop so callers can handle it.
        filer.pushBackItem(item)
        break
      }

      filer.readItem()
      const n = Number(item.value)
      switch (code) {
        case 1:
          lines.push(pending + String(item.value))
          pending = ''
          break
        case 3:
          pending += String(item.value)
          break
        case 70:
          version = n
          break
        case 350:
          this._historyObjectSoftId = String(item.value)
          break
        case 2:
          this._guid = String(item.value)
          break
        case 290:
          this._satCache = n !== 0
          break
        default:
          this.applyModelerEntityDxfGroup(code, n)
          break
      }
    }

    if (pending) lines.push(pending)
    const data = lines.join('\n')
    const satText = acdbIsEncryptedAcisData(data)
      ? acdbDecryptAcisData(
          filer.isBinaryDxf ? data : data.replace(/\^ /g, '^')
        )
      : data
    this.setAcisData(satText, version)
    return this
  }

  /**
   * Handles entity-specific DXF groups after the shared modeler payload
   * (for example SURFACE U/V isoline densities).
   *
   * @param _code - DXF group code.
   * @param _value - Numeric group value.
   * @returns True when the group was consumed by the subclass.
   */
  protected applyModelerEntityDxfGroup(_code: number, _value: number): boolean {
    return false
  }
}

/**
 * Represents a 3D solid (ACIS/ASM B-rep) entity, such as those created by
 * AutoCAD's BOX, WEDGE, EXTRUDE, or boolean solid-modeling commands.
 *
 * Binary SAB data renders as shaded triangles when all faces have supported
 * planar or conical boundary topologies. Unsupported SAB faces and SAT text
 * retain the decoded wireframe; isolated SAT `point` records fall back to a
 * bounding-box wireframe.
 */
export class AcDb3dSolid extends AcDbModelerGeometry {
  /** The entity type name. */
  static override typeName: string = '3dSolid'

  override get dxfTypeName() {
    return '3DSOLID'
  }
}
