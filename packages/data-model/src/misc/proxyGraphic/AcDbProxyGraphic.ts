import { AcCmColor, AcCmColorMethod } from '@mlightcad/common'
import {
  AcGeArea2d,
  AcGeBox3d,
  AcGeCircArc3d,
  AcGeEllipseArc3d,
  acgeGetOcsReferenceVector,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGePolyline2d,
  AcGePolyline2dVertex,
  acgeTransformOcsPointToWcs,
  AcGeVector3d,
  AcGeVector3dLike,
  TAU
} from '@mlightcad/geometry-engine'
import {
  AcGiEntity,
  AcGiHatchStyle,
  AcGiLineWeight,
  AcGiMTextAttachmentPoint,
  AcGiMTextData,
  AcGiMTextFlowDirection,
  AcGiRenderer,
  AcGiStyleType,
  AcGiTextStyle
} from '@mlightcad/graphic-interface'

import type { AcDbDatabase } from '../../database/AcDbDatabase.js'
import {
  acdbEscapePlainTextForMText,
  acdbEstimatePlainTextWidth,
  acdbExpandBoxByOrientedTextRect
} from '../../entity/AcDbTextExtentsHelpers.js'
import { acdbResolveDwgCodePageEncoding } from '../AcDbCodePage.js'
import { ByBlock, ByLayer, DEFAULT_TEXT_STYLE } from '../AcDbConstants.js'
import {
  RAW_COLOR_TYPE_ACI,
  RAW_COLOR_TYPE_BY_BLOCK,
  RAW_COLOR_TYPE_BY_LAYER,
  RAW_COLOR_TYPE_RGB
} from '../AcDbMLeaderStyleColorCodec.js'
import {
  acdbCombineDxfBinaryChunks,
  AcDbProxyGraphicBitStream,
  AcDbProxyGraphicByteStream
} from './AcDbProxyGraphicBinaryStream.js'

/**
 * Maximum number of bytes written to each DXF group code **310** chunk when
 * exporting proxy graphics.
 *
 * AutoCAD splits large binary payloads into 127-byte hexadecimal records.
 */
export const ACDB_PROXY_GRAPHIC_CHUNK_SIZE = 127

/**
 * Proxy-graphic command type codes defined by ODA and used by ezdxf.
 *
 * Each record in a proxy-graphic stream begins with an 8-byte header
 * `(size, type)` followed by a type-specific payload. Attribute commands affect
 * subsequent geometry; matrix commands push and pop a transform stack.
 */
export enum AcDbProxyGraphicType {
  /** Axis-aligned bounding box extents (type code 1). */
  Extents = 1,
  /** Circle defined by center, radius, and normal (type code 2). */
  Circle = 2,
  /** Circle defined by three points (type code 3). */
  Circle3P = 3,
  /** Circular arc defined by center, radius, normal, start vector, and sweep (type code 4). */
  CircularArc = 4,
  /** Circular arc defined by three points (type code 5). */
  CircularArc3P = 5,
  /** Open polyline or single-point entity (type code 6). */
  Polyline = 6,
  /** Closed polygon, optionally filled (type code 7). */
  Polygon = 7,
  /** Rectangular grid mesh (type code 8). */
  Mesh = 8,
  /** Faceted shell rendered as filled faces or edge segments (type code 9). */
  Shell = 9,
  /** Single-byte text primitive (type code 10). */
  Text = 10,
  /** Extended single-byte text primitive (type code 11). */
  Text2 = 11,
  /** Construction line through two points (type code 12). */
  Xline = 12,
  /** Ray from a base point through a second point (type code 13). */
  Ray = 13,
  /** Sets the ACI color index for subsequent geometry (type code 14). */
  AttributeColor = 14,
  /** Sets the layer by table index for subsequent geometry (type code 16). */
  AttributeLayer = 16,
  /** Sets the linetype by table index for subsequent geometry (type code 18). */
  AttributeLinetype = 18,
  /** Marker attribute reserved by the format (type code 19). */
  AttributeMarker = 19,
  /** Sets AcGiFillType (`1` = FillAlways, `2` = FillNever) for subsequent geometry (type code 20). */
  AttributeFill = 20,
  /** Sets true-color or special color encoding (type code 22). */
  AttributeTrueColor = 22,
  /** Sets lineweight for subsequent geometry (type code 23). */
  AttributeLineweight = 23,
  /** Sets linetype scale for subsequent geometry (type code 24). */
  AttributeLtscale = 24,
  /** Sets thickness for subsequent geometry (type code 25). */
  AttributeThickness = 25,
  /** Pushes a clip boundary onto the clip stack (type code 27). */
  PushClip = 27,
  /** Pops the top clip boundary off the clip stack (type code 28). */
  PopClip = 28,
  /** Pushes a 4×4 transform matrix onto the matrix stack (type code 29). */
  PushMatrix = 29,
  /** Pushes a normal-derived plane transform matrix onto the matrix stack (type code 30). */
  PushMatrix2 = 30,
  /** Pops the top transform matrix off the matrix stack (type code 31). */
  PopMatrix = 31,
  /** Polyline with an appended normal vector (type code 32). */
  PolylineWithNormals = 32,
  /** Lightweight polyline encoded with DWG bit fields (type code 33). */
  LwPolyline = 33,
  /** Unicode text primitive (type code 36). */
  UnicodeText = 36,
  /** Extended Unicode text primitive (type code 38). */
  UnicodeText2 = 38,
  /** Elliptical arc primitive (type code 44). */
  EllipticArc = 44
}

/** World Z axis used as the default entity normal. */
const Z_AXIS = AcGeVector3d.Z_AXIS

/** Maximum raw lineweight value before sign extension is applied. */
const MAX_VALID_LINEWEIGHT = 0x211

/** AcGiFillType::kAcGiFillAlways value in ODA proxy graphics. */
const ACGI_FILL_ALWAYS = 1

/** Safety bound on vertices decoded per mesh/shell/lwpolyline chunk. */
const MAX_CHUNK_VERTICES = 200_000

/**
 * Options that configure proxy-graphic decoding and rendering context.
 */
export interface AcDbProxyGraphicOptions {
  /**
   * Database used to resolve layer and linetype indices and to obtain point
   * display settings (`pdmode`, `pdsize`), version, and code page.
   */
  database?: AcDbDatabase
  /**
   * Drawing version string that selects version-specific field layouts.
   *
   * Example: `'AC1015'`, `'AC1024'`.
   */
  dxfversion?: string
  /**
   * Character encoding for embedded single-byte text commands.
   *
   * When omitted, resolved from `database.dwgCodePage` when available, then
   * `'windows-1252'` for versions before `'AC1024'` or `'utf-8'` otherwise.
   */
  encoding?: string
  /** Default layer name applied before any {@link AcDbProxyGraphicType.AttributeLayer} command. */
  defaultLayer?: string
  /**
   * Object id of the owning entity, stamped on every emitted drawable.
   * Renderers treat id-less glyph drawables as shareable linetype symbols.
   */
  objectId?: string
}

/**
 * Decodes a packed 32-bit proxy-graphic color value into ACI or RGB parts.
 *
 * @param raw - Packed color dword from an {@link AcDbProxyGraphicType.AttributeTrueColor} chunk.
 * @returns Decoded color index and/or 24-bit RGB value.
 */
function decodeProxyGraphicRawColor(raw: number): {
  colorIndex?: number
  rgb?: number
} {
  const type = (raw >> 24) & 0xff
  if (type === RAW_COLOR_TYPE_RGB) {
    return { rgb: raw & 0xffffff }
  }
  if (type === RAW_COLOR_TYPE_BY_LAYER) {
    return { colorIndex: 256 }
  }
  if (type === RAW_COLOR_TYPE_BY_BLOCK) {
    return { colorIndex: 0 }
  }
  if (type === RAW_COLOR_TYPE_ACI) {
    return { colorIndex: raw & 0xff }
  }
  return { colorIndex: raw & 0xff }
}

/**
 * Converts a {@link AcGeVector3dLike} object to an {@link AcGeVector3d}.
 *
 * @param v - Input vector-like value.
 * @returns A concrete 3D vector with `z` defaulting to `0` when omitted.
 */
function vectorFromLike(v: AcGeVector3dLike) {
  return new AcGeVector3d(v.x, v.y, v.z ?? 0)
}

/**
 * Converts a {@link AcGePoint3dLike} object to an {@link AcGePoint3d}.
 *
 * @param p - Input point-like value.
 * @returns A concrete 3D point with `z` defaulting to `0` when omitted.
 */
function pointFromLike(p: AcGePoint3dLike) {
  return new AcGePoint3d(p.x, p.y, p.z ?? 0)
}

/**
 * Converts a numeric vertex tuple to a {@link AcGePoint3dLike} object.
 *
 * @param v - Vertex as `[x, y, z]`.
 * @returns A point-like object suitable for geometry helpers.
 */
function vertexTuple(v: [number, number, number]): AcGePoint3dLike {
  return { x: v[0], y: v[1], z: v[2] }
}

/**
 * Formats single-line AutoCAD TEXT content for rendering through {@link AcGiRenderer.mtext}.
 *
 * Escapes MTEXT metacharacters (`\`, `{`, `}`) first, then translates classic
 * `%%` control codes (`%%c`, `%%d`, `%%p`, `%%u`, `%%o`, `%%%%`, `%%nnn`).
 *
 * @param rawText - Literal text decoded from the proxy-graphic stream.
 * @param options - `raw` disables `%%` translation; `isUnderlined` and
 *   `isOverlined` open underline/overline for the whole string.
 * @returns MTEXT-safe content string.
 */
function formatProxyTextForMText(
  rawText: string,
  options: {
    raw: boolean
    isUnderlined?: boolean
    isOverlined?: boolean
  }
): string {
  const escaped = acdbEscapePlainTextForMText(rawText)
  if (options.raw) {
    return escaped
  }

  let underlineOpen = Boolean(options.isUnderlined)
  let overlineOpen = Boolean(options.isOverlined)
  let prefix = ''
  if (underlineOpen) prefix += '\\L'
  if (overlineOpen) prefix += '\\O'

  const body = escaped.replace(
    /%%(\d{1,3}|[cCdDpPuUoO%])/g,
    (_match, code: string) => {
      if (code === '%') return '%'
      if (code === 'c' || code === 'C') return 'Ø'
      if (code === 'd' || code === 'D') return '°'
      if (code === 'p' || code === 'P') return '±'
      if (code === 'u' || code === 'U') {
        underlineOpen = !underlineOpen
        return underlineOpen ? '\\L' : '\\l'
      }
      if (code === 'o' || code === 'O') {
        overlineOpen = !overlineOpen
        return overlineOpen ? '\\O' : '\\o'
      }
      const n = Number.parseInt(code, 10)
      if (Number.isFinite(n) && n > 0 && n <= 255) {
        return acdbEscapePlainTextForMText(String.fromCharCode(n))
      }
      return `%%${code}`
    }
  )

  let suffix = ''
  if (overlineOpen) suffix += '\\o'
  if (underlineOpen) suffix += '\\l'
  return `${prefix}${body}${suffix}`
}

/**
 * Computes the 3D circumcenter and plane normal of three non-collinear points.
 *
 * Around the returned `normal = normalize((p2 - p1) × (p3 - p1))`, the ordered
 * triple `p1 -> p2 -> p3` always sweeps counter-clockwise.
 *
 * @param p1 - First point on the circle.
 * @param p2 - Second point on the circle.
 * @param p3 - Third point on the circle.
 * @returns Circle center, radius, and unit plane normal, or `undefined` when
 *   the points are (nearly) collinear.
 */
function computeCircumcircle3d(
  p1: AcGePoint3d,
  p2: AcGePoint3d,
  p3: AcGePoint3d
): { center: AcGePoint3d; radius: number; normal: AcGeVector3d } | undefined {
  const a = new AcGeVector3d().subVectors(p2, p1)
  const b = new AcGeVector3d().subVectors(p3, p1)
  const cross = new AcGeVector3d().crossVectors(a, b)
  const denom = 2 * cross.lengthSq()
  if (!Number.isFinite(denom) || denom <= 1e-20) {
    return undefined
  }
  const aLenSq = a.lengthSq()
  const bLenSq = b.lengthSq()
  // offset = ((|a|^2 b - |b|^2 a) × (a × b)) / (2 |a × b|^2)
  const term = b
    .clone()
    .multiplyScalar(aLenSq)
    .sub(a.clone().multiplyScalar(bLenSq))
  const offset = new AcGeVector3d()
    .crossVectors(term, cross)
    .multiplyScalar(1 / denom)
  const center = p1.clone().add(offset)
  const radius = offset.length()
  if (!Number.isFinite(radius) || radius <= 0) {
    return undefined
  }
  return {
    center,
    radius,
    normal: cross.normalize()
  }
}

/**
 * Lightweight bounds-accumulating renderer used when a proxy-graphic stream
 * omits an explicit {@link AcDbProxyGraphicType.Extents} chunk.
 *
 * @param box - Box expanded in place by every primitive drawn through the
 *   returned renderer.
 * @returns A renderer whose primitive methods only accumulate bounds.
 */
function createBoundsCollectorRenderer(box: AcGeBox3d): AcGiRenderer {
  const dummyEntity = {} as AcGiEntity
  const traits = {
    color: new AcCmColor(AcCmColorMethod.ByLayer),
    lineType: {
      name: ByLayer,
      type: 'ByLayer' as AcGiStyleType,
      standardFlag: 0,
      description: '',
      totalPatternLength: 0
    },
    lineTypeScale: 1,
    lineWeight: AcGiLineWeight.ByLineWeightDefault,
    fillType: {
      solidFill: false,
      patternAngle: 0,
      definitionLines: []
    } as AcGiHatchStyle,
    transparency: undefined as never,
    thickness: 0,
    layer: '0',
    drawOrder: 0
  }

  return {
    subEntityTraits: traits,
    context: undefined as never,
    group: () => dummyEntity,
    point: (pt: AcGePoint3d) => {
      box.expandByPoint(pt)
      return dummyEntity
    },
    circularArc: (arc: AcGeCircArc3d) => {
      for (const pt of arc.getPoints(32)) {
        box.expandByPoint(pt)
      }
      return dummyEntity
    },
    ellipticalArc: (ellipse: AcGeEllipseArc3d) => {
      for (const pt of ellipse.getPoints(32)) {
        box.expandByPoint(pt)
      }
      return dummyEntity
    },
    lines: (pts: AcGePoint3dLike[]) => {
      for (const pt of pts) {
        box.expandByPoint(pt)
      }
      return dummyEntity
    },
    lineSegments: (array: Float32Array, itemSize: number) => {
      for (let i = 0; i + itemSize <= array.length; i += itemSize) {
        box.expandByPoint({
          x: array[i],
          y: itemSize > 1 ? array[i + 1] : 0,
          z: itemSize > 2 ? array[i + 2] : 0
        })
      }
      return dummyEntity
    },
    area: (area: AcGeArea2d) => {
      for (const loop of area.loops) {
        const box2d = loop.box
        box.expandByPoint({ x: box2d.min.x, y: box2d.min.y, z: 0 })
        box.expandByPoint({ x: box2d.max.x, y: box2d.max.y, z: 0 })
      }
      return dummyEntity
    },
    offsetRing: (outer: AcGePoint3dLike[], inner: AcGePoint3dLike[]) => {
      for (const pt of outer) box.expandByPoint(pt)
      for (const pt of inner) box.expandByPoint(pt)
      return dummyEntity
    },
    mtext: (mtext: AcGiMTextData) => {
      const width = acdbEstimatePlainTextWidth(
        mtext.text,
        mtext.height,
        Math.abs(mtext.widthFactor ?? 1)
      )
      acdbExpandBoxByOrientedTextRect(
        box,
        mtext.position,
        width,
        mtext.height,
        mtext.attachmentPoint ?? AcGiMTextAttachmentPoint.BaselineLeft,
        mtext.rotation ?? 0
      )
      return dummyEntity
    },
    shape: () => dummyEntity,
    image: () => dummyEntity,
    setFontMapping: () => {}
  }
}

/**
 * Decodes AutoCAD proxy-entity graphics binary data and renders primitives
 * through {@link AcGiRenderer}.
 *
 * A proxy-graphic buffer is a sequence of length-prefixed chunks. Each chunk
 * begins with a little-endian header `(size, type)` where `size` includes the
 * 8-byte header itself. Geometry commands emit drawable entities; attribute
 * commands update a lightweight graphics-state machine (color, layer, linetype,
 * fill, and so on).
 *
 * The implementation follows the ODA proxy-graphic format used by ezdxf's
 * `ProxyGraphic` module, extended with mesh, clip, `PushMatrix2`, full
 * `LWPOLYLINE` decoding, and extended Text2 style fields.
 *
 * @see {@link AcDbProxyEntity.subWorldDraw}
 */
export class AcDbProxyGraphic {
  /** Full proxy-graphic byte stream including the 8-byte stream prefix. */
  private readonly _buffer: Uint8Array

  /** Index of the first chunk header. Skips the 8-byte stream prefix. */
  private readonly _index = 8

  /** Optional drawing database used for symbol-table lookups. */
  private readonly _database?: AcDbDatabase

  /** Drawing version string passed to bit-stream readers. */
  private readonly _dxfversion: string

  /** Text encoding used for single-byte text commands. */
  private readonly _encoding: string

  /** Current ACI color index for subsequent geometry. `256` means ByLayer. */
  private _colorIndex = 256

  /** Current 24-bit RGB color when set by a true-color attribute. */
  private _rgbColor?: number

  /** Layer name restored by {@link resetState} before each stream pass. */
  private readonly _defaultLayer: string

  /** Current layer name for subsequent geometry. */
  private _layer = '0'

  /** Current linetype name for subsequent geometry. */
  private _linetype = ByLayer

  /** Current lineweight for subsequent geometry. */
  private _lineweight: AcGiLineWeight = AcGiLineWeight.ByLineWeightDefault

  /** Current linetype scale for subsequent geometry. */
  private _ltscale = 1

  /** Current thickness for subsequent geometry. */
  private _thickness = 0

  /**
   * Persistent AcGi fill state (`true` when `kAcGiFillAlways = 1` is active).
   * Remains in effect until changed by another {@link AcDbProxyGraphicType.AttributeFill} command.
   */
  private _fill = false

  /** Layer names indexed by {@link AcDbProxyGraphicType.AttributeLayer} values. */
  private readonly _layers: string[] = []

  /** Linetype names indexed by {@link AcDbProxyGraphicType.AttributeLinetype} values. */
  private readonly _linetypes: string[] = []

  /** Active composed transform stack applied to decoded points and vectors. */
  private readonly _matrices: AcGeMatrix3d[] = []

  /** Most recently parsed extents corners, when an EXTENTS chunk was seen. */
  private _extents?: AcGePoint3d[]

  /** See {@link AcDbProxyGraphicOptions.objectId}. */
  private readonly _objectId?: string

  /**
   * Creates a proxy-graphic parser over the given byte stream.
   *
   * When a {@link AcDbDatabase} is supplied, layer and linetype tables are
   * cached so attribute commands can resolve table indices to names, and the
   * database version and code page are used as defaults for `dxfversion` and
   * `encoding`.
   *
   * @param data - Raw proxy-graphic bytes from a proxy entity.
   * @param options - Optional decoding and rendering context.
   */
  constructor(data: Uint8Array, options: AcDbProxyGraphicOptions = {}) {
    this._buffer = data
    this._database = options.database
    this._objectId = options.objectId
    this._dxfversion =
      options.dxfversion ?? options.database?.version?.name ?? 'AC1015'
    const dbEncoding = options.database?.dwgCodePage
      ? acdbResolveDwgCodePageEncoding(options.database.dwgCodePage)
      : null
    this._encoding =
      options.encoding ??
      dbEncoding ??
      (this._dxfversion < 'AC1024' ? 'windows-1252' : 'utf-8')
    this._defaultLayer = options.defaultLayer ?? '0'
    this._layer = this._defaultLayer

    if (this._database) {
      this._database.tables.layerTable
        .newIterator()
        .toArray()
        .forEach(layer => this._layers.push(layer.name))
      this._database.tables.linetypeTable
        .newIterator()
        .toArray()
        .forEach(linetype => this._linetypes.push(linetype.name))
    }
  }

  /**
   * Gets the most recently parsed extents corners.
   *
   * @returns Minimum and maximum corners from the last EXTENTS chunk (or from
   *   the primitive-bounds fallback of {@link scanExtents}), or `undefined`
   *   when no extents have been computed.
   */
  get extents() {
    return this._extents
  }

  /**
   * Scans the buffer for an {@link AcDbProxyGraphicType.Extents} chunk, falling
   * back to computing the bounding box of decoded geometric primitives when no
   * explicit EXTENTS chunk is present.
   *
   * @returns The minimum and maximum corners when geometry or extents exist,
   *   otherwise `undefined`.
   */
  scanExtents(): [AcGePoint3d, AcGePoint3d] | undefined {
    const buffer = this._buffer
    let index = this._index
    while (index + 8 <= buffer.length) {
      const headerView = new DataView(
        buffer.buffer,
        buffer.byteOffset + index,
        8
      )
      const size = headerView.getUint32(0, true)
      const type = headerView.getUint32(4, true)
      if (size < 8) {
        break
      }
      const chunkEnd = Math.min(buffer.length, index + size)
      if (type === AcDbProxyGraphicType.Extents) {
        const chunk = buffer.subarray(index + 8, chunkEnd)
        try {
          this.readExtents(chunk)
        } catch {
          this._extents = undefined
          break
        }
        if (this._extents?.length === 2) {
          return [this._extents[0], this._extents[1]]
        }
        break
      }
      index += size
    }

    // Fallback: compute bounds from decoded primitives (excluding infinite Xline/Ray)
    const box = new AcGeBox3d()
    const collector = createBoundsCollectorRenderer(box)
    this.worldDrawInternal(collector, true)
    if (!box.isEmpty()) {
      const corners: [AcGePoint3d, AcGePoint3d] = [
        new AcGePoint3d(box.min.x, box.min.y, box.min.z),
        new AcGePoint3d(box.max.x, box.max.y, box.max.z)
      ]
      this._extents = corners
      return corners
    }
    return undefined
  }

  /**
   * Parses the full proxy-graphic stream and renders drawable primitives.
   *
   * Renderer sub-entity traits are saved before parsing and restored afterward
   * so attribute commands do not leak state to the caller.
   *
   * @param renderer - Target graphics renderer.
   * @returns A grouped {@link AcGiEntity} when at least one primitive was
   *   emitted, otherwise `undefined`.
   */
  worldDraw(renderer: AcGiRenderer): AcGiEntity | undefined {
    return this.worldDrawInternal(renderer, false)
  }

  /**
   * Shared stream walker behind {@link worldDraw} and the {@link scanExtents}
   * fallback. Malformed chunks are skipped instead of aborting the pass.
   *
   * @param renderer - Target graphics renderer.
   * @param skipInfiniteLines - When `true`, XLINE and RAY chunks are ignored
   *   (used for bounds collection).
   * @returns A grouped {@link AcGiEntity} when at least one primitive was
   *   emitted, otherwise `undefined`.
   */
  private worldDrawInternal(
    renderer: AcGiRenderer,
    skipInfiniteLines: boolean
  ): AcGiEntity | undefined {
    const entities: AcGiEntity[] = []
    const traits = renderer.subEntityTraits
    const previousFillType = traits.fillType
      ? {
          ...traits.fillType,
          definitionLines: [...(traits.fillType.definitionLines ?? [])]
        }
      : undefined
    const previousTraits = {
      color: traits.color.clone(),
      lineType: traits.lineType,
      lineTypeScale: traits.lineTypeScale,
      lineWeight: traits.lineWeight,
      layer: traits.layer,
      thickness: traits.thickness,
      drawOrder: traits.drawOrder
    }

    this.resetState()

    const buffer = this._buffer
    let index = this._index

    while (index + 8 <= buffer.length) {
      const headerView = new DataView(
        buffer.buffer,
        buffer.byteOffset + index,
        8
      )
      const size = headerView.getUint32(0, true)
      const type = headerView.getUint32(4, true)
      if (size < 8) {
        break
      }
      const chunkEnd = Math.min(buffer.length, index + size)
      const chunk = buffer.subarray(index + 8, chunkEnd)
      try {
        if (
          !skipInfiniteLines ||
          (type !== AcDbProxyGraphicType.Xline &&
            type !== AcDbProxyGraphicType.Ray)
        ) {
          this.dispatchChunk(renderer, entities, type, chunk)
        }
      } catch {
        // Malformed chunk payload: skip and continue with remaining stream.
      }
      index += size
    }

    traits.color = previousTraits.color
    traits.lineType = previousTraits.lineType
    traits.lineTypeScale = previousTraits.lineTypeScale
    traits.lineWeight = previousTraits.lineWeight
    traits.layer = previousTraits.layer
    traits.thickness = previousTraits.thickness
    traits.drawOrder = previousTraits.drawOrder
    if (previousFillType) {
      traits.fillType = previousFillType
    }

    if (entities.length === 0) {
      return undefined
    }
    return renderer.group(entities)
  }

  /**
   * Resets the graphics-state machine to its initial values so repeated stream
   * passes (for example {@link scanExtents} followed by {@link worldDraw}) do
   * not inherit attribute state from a previous pass.
   */
  private resetState() {
    this._colorIndex = 256
    this._rgbColor = undefined
    this._layer = this._defaultLayer
    this._linetype = ByLayer
    this._lineweight = AcGiLineWeight.ByLineWeightDefault
    this._ltscale = 1
    this._thickness = 0
    this._fill = false
    this._matrices.length = 0
  }

  /**
   * Dispatches a single proxy-graphic chunk to the appropriate handler.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param type - Chunk type code from {@link AcDbProxyGraphicType}.
   * @param data - Chunk payload bytes excluding the 8-byte header.
   */
  private dispatchChunk(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    type: number,
    data: Uint8Array
  ) {
    switch (type) {
      case AcDbProxyGraphicType.Extents:
        this.readExtents(data)
        break
      case AcDbProxyGraphicType.Circle:
        this.drawCircle(renderer, entities, data)
        break
      case AcDbProxyGraphicType.Circle3P:
        this.drawCircle3P(renderer, entities, data)
        break
      case AcDbProxyGraphicType.CircularArc:
        this.drawCircularArc(renderer, entities, data)
        break
      case AcDbProxyGraphicType.CircularArc3P:
        this.drawCircularArc3P(renderer, entities, data)
        break
      case AcDbProxyGraphicType.EllipticArc:
        this.drawEllipticArc(renderer, entities, data)
        break
      case AcDbProxyGraphicType.Polyline:
        this.drawPolyline(renderer, entities, data, false)
        break
      case AcDbProxyGraphicType.PolylineWithNormals:
        this.drawPolyline(renderer, entities, data, true)
        break
      case AcDbProxyGraphicType.Polygon:
        this.drawPolygon(renderer, entities, data)
        break
      case AcDbProxyGraphicType.Mesh:
        this.drawMesh(renderer, entities, data)
        break
      case AcDbProxyGraphicType.LwPolyline:
        this.drawLwPolyline(renderer, entities, data)
        break
      case AcDbProxyGraphicType.Shell:
        this.drawShell(renderer, entities, data)
        break
      case AcDbProxyGraphicType.Text:
        this.drawText(renderer, entities, data, false)
        break
      case AcDbProxyGraphicType.UnicodeText:
        this.drawText(renderer, entities, data, true)
        break
      case AcDbProxyGraphicType.Text2:
        this.drawText2(renderer, entities, data, false)
        break
      case AcDbProxyGraphicType.UnicodeText2:
        this.drawText2(renderer, entities, data, true)
        break
      case AcDbProxyGraphicType.Xline:
        this.drawXline(renderer, entities, data, false)
        break
      case AcDbProxyGraphicType.Ray:
        this.drawXline(renderer, entities, data, true)
        break
      case AcDbProxyGraphicType.AttributeColor:
        this.readAttributeColor(data)
        break
      case AcDbProxyGraphicType.AttributeLayer:
        this.readAttributeLayer(data)
        break
      case AcDbProxyGraphicType.AttributeLinetype:
        this.readAttributeLinetype(data)
        break
      case AcDbProxyGraphicType.AttributeFill:
        this.readAttributeFill(data)
        break
      case AcDbProxyGraphicType.AttributeTrueColor:
        this.readAttributeTrueColor(data)
        break
      case AcDbProxyGraphicType.AttributeLineweight:
        this.readAttributeLineweight(data)
        break
      case AcDbProxyGraphicType.AttributeLtscale:
        this.readAttributeLtscale(data)
        break
      case AcDbProxyGraphicType.AttributeThickness:
        this.readAttributeThickness(data)
        break
      case AcDbProxyGraphicType.PushClip:
      case AcDbProxyGraphicType.PopClip:
        break
      case AcDbProxyGraphicType.PushMatrix:
        this.pushMatrix(data)
        break
      case AcDbProxyGraphicType.PushMatrix2:
        this.pushMatrix2(data)
        break
      case AcDbProxyGraphicType.PopMatrix:
        this.popMatrix()
        break
      default:
        break
    }
  }

  /**
   * Applies the current proxy-graphic graphics state to renderer traits.
   *
   * @param renderer - Target graphics renderer whose {@link AcGiRenderer.subEntityTraits}
   *   are updated in place.
   * @param filled - When `true`, a solid fill style is applied and the draw
   *   order is lowered so outlines render on top of the fill.
   */
  private applyTraits(renderer: AcGiRenderer, filled = false) {
    const traits = renderer.subEntityTraits
    traits.layer = this._layer
    traits.lineTypeScale = this._ltscale
    traits.thickness = this._thickness
    traits.lineWeight = this._lineweight
    traits.drawOrder = filled ? -1 : 0
    traits.fillType = {
      solidFill: filled,
      patternAngle: 0,
      definitionLines: []
    }

    if (this._rgbColor != null) {
      traits.color = new AcCmColor(AcCmColorMethod.ByColor, this._rgbColor)
    } else if (this._colorIndex === 256) {
      traits.color = new AcCmColor(AcCmColorMethod.ByLayer)
    } else if (this._colorIndex === 0) {
      traits.color = new AcCmColor(AcCmColorMethod.ByBlock)
    } else {
      traits.color = new AcCmColor(AcCmColorMethod.ByACI, this._colorIndex)
    }

    traits.lineType = {
      name: this._linetype,
      type: this.resolveLineStyleType(),
      standardFlag: 0,
      description: '',
      totalPatternLength: 0
    }
  }

  /**
   * Maps the current linetype name to a renderer style-type enum value.
   *
   * @returns `'ByLayer'`, `'ByBlock'`, or `'UserSpecified'`.
   */
  private resolveLineStyleType(): AcGiStyleType {
    if (this._linetype === ByLayer) return 'ByLayer'
    if (this._linetype === ByBlock) return 'ByBlock'
    return 'UserSpecified'
  }

  /** Top of the composed matrix stack, or `undefined` when the stack is empty. */
  private get activeMatrix(): AcGeMatrix3d | undefined {
    return this._matrices.length > 0
      ? this._matrices[this._matrices.length - 1]
      : undefined
  }

  /**
   * Pushes `parent × localMatrix` so nested matrices accumulate.
   *
   * @param localMatrix - Matrix decoded from the current push chunk.
   */
  private pushComposedMatrix(localMatrix: AcGeMatrix3d) {
    const parent = this.activeMatrix
    if (parent) {
      this._matrices.push(parent.clone().multiply(localMatrix))
    } else {
      this._matrices.push(localMatrix)
    }
  }

  /**
   * Applies the active matrix stack to a point.
   *
   * @param point - Source point in proxy-graphic coordinates.
   * @returns The transformed {@link AcGePoint3d}.
   */
  private transformPoint(point: AcGePoint3dLike | [number, number, number]) {
    const like = Array.isArray(point) ? vertexTuple(point) : point
    const transformed = pointFromLike(like)
    const matrix = this.activeMatrix
    if (matrix) {
      transformed.applyMatrix4(matrix)
    }
    return transformed
  }

  /**
   * Applies the linear part of the active matrix stack to a vector without
   * normalizing so directional scale is preserved.
   *
   * @param vector - Source vector in proxy-graphic coordinates.
   * @returns The transformed (non-normalized) vector.
   */
  private transformLinearVector(
    vector: AcGeVector3dLike | [number, number, number]
  ): AcGeVector3d {
    const like = Array.isArray(vector) ? vertexTuple(vector) : vector
    const origin = this.transformPoint({ x: 0, y: 0, z: 0 })
    const tip = this.transformPoint(like)
    return new AcGeVector3d().subVectors(tip, origin)
  }

  /**
   * Applies the active matrix stack to a direction vector and normalizes it.
   *
   * @param vector - Source vector in proxy-graphic coordinates.
   * @returns The transformed unit vector.
   */
  private transformVector(vector: AcGeVector3dLike | [number, number, number]) {
    const transformed = this.transformLinearVector(vector)
    if (
      !Number.isFinite(transformed.lengthSq()) ||
      transformed.lengthSq() < 1e-24
    ) {
      return Z_AXIS.clone()
    }
    return transformed.normalize()
  }

  /**
   * Appends a drawable entity to the output list when defined, stamping it
   * with {@link AcDbProxyGraphicOptions.objectId} when one was supplied.
   *
   * @param entities - Accumulator for emitted drawable entities.
   * @param entity - Entity returned by the renderer, if any.
   */
  private pushEntity(entities: AcGiEntity[], entity?: AcGiEntity) {
    if (entity) {
      if (this._objectId) entity.objectId = this._objectId
      entities.push(entity)
    }
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.Extents} chunk.
   *
   * @param data - Chunk payload containing minimum and maximum vertices.
   */
  private readExtents(data: Uint8Array) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const min = bs.readVertex()
    const max = bs.readVertex()
    this._extents = [
      new AcGePoint3d(min[0], min[1], min[2]),
      new AcGePoint3d(max[0], max[1], max[2])
    ]
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeColor} chunk.
   *
   * @param data - Chunk payload containing a 32-bit ACI color index.
   */
  private readAttributeColor(data: Uint8Array) {
    if (data.byteLength < 4) return
    const value = new DataView(data.buffer, data.byteOffset, 4).getUint32(
      0,
      true
    )
    this._rgbColor = undefined
    this._colorIndex = value > 256 || value < 0 ? 256 : value
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeLayer} chunk.
   *
   * @param data - Chunk payload containing a layer-table index.
   */
  private readAttributeLayer(data: Uint8Array) {
    if (data.byteLength < 4) return
    const index = new DataView(data.buffer, data.byteOffset, 4).getUint32(
      0,
      true
    )
    if (index < this._layers.length) {
      this._layer = this._layers[index]
    }
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeLinetype} chunk.
   *
   * Index `32766` means ByBlock and `32767` means ByLayer. Other indices are
   * resolved against the linetype table after its leading ByBlock/ByLayer
   * records; out-of-range indices fall back to ByLayer.
   *
   * @param data - Chunk payload containing a linetype-table index.
   */
  private readAttributeLinetype(data: Uint8Array) {
    if (data.byteLength < 4) return
    const index = new DataView(data.buffer, data.byteOffset, 4).getUint32(
      0,
      true
    )
    if (index === 32766) {
      this._linetype = ByBlock
    } else if (index === 32767) {
      this._linetype = ByLayer
    } else if (index + 2 < this._linetypes.length) {
      this._linetype = this._linetypes[index + 2]
    } else {
      this._linetype = ByLayer
    }
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeFill} chunk.
   *
   * ObjectARX `AcGiFillType`: `1` = `kAcGiFillAlways`, `2` = `kAcGiFillNever`.
   *
   * @param data - Chunk payload containing a 32-bit `AcGiFillType` value; only
   *   `kAcGiFillAlways` enables fill.
   */
  private readAttributeFill(data: Uint8Array) {
    if (data.byteLength < 4) return
    const fillType = new DataView(data.buffer, data.byteOffset, 4).getUint32(
      0,
      true
    )
    this._fill = fillType === ACGI_FILL_ALWAYS
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeTrueColor} chunk.
   *
   * @param data - Chunk payload containing a packed true-color dword.
   */
  private readAttributeTrueColor(data: Uint8Array) {
    if (data.byteLength < 4) return
    const raw = new DataView(data.buffer, data.byteOffset, 4).getUint32(0, true)
    const decoded = decodeProxyGraphicRawColor(raw)
    this._rgbColor = decoded.rgb
    if (decoded.colorIndex != null) {
      this._colorIndex = decoded.colorIndex
    }
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeLineweight} chunk.
   *
   * @param data - Chunk payload containing a raw lineweight value.
   */
  private readAttributeLineweight(data: Uint8Array) {
    if (data.byteLength < 4) return
    const lw = new DataView(data.buffer, data.byteOffset, 4).getUint32(0, true)
    if (lw > MAX_VALID_LINEWEIGHT) {
      this._lineweight = (lw - 0x100000000) as AcGiLineWeight
    } else {
      this._lineweight = lw as AcGiLineWeight
    }
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeLtscale} chunk.
   *
   * @param data - Chunk payload containing a little-endian double.
   */
  private readAttributeLtscale(data: Uint8Array) {
    if (data.byteLength < 8) return
    this._ltscale = new DataView(data.buffer, data.byteOffset, 8).getFloat64(
      0,
      true
    )
  }

  /**
   * Parses an {@link AcDbProxyGraphicType.AttributeThickness} chunk.
   *
   * @param data - Chunk payload containing a little-endian double.
   */
  private readAttributeThickness(data: Uint8Array) {
    if (data.byteLength < 8) return
    this._thickness = new DataView(data.buffer, data.byteOffset, 8).getFloat64(
      0,
      true
    )
  }

  /**
   * Parses a {@link AcDbProxyGraphicType.PushMatrix} chunk and composes it
   * with the current top of the matrix stack.
   *
   * @param data - Chunk payload containing 16 little-endian doubles.
   */
  private pushMatrix(data: Uint8Array) {
    if (data.byteLength < 128) return
    const view = new DataView(data.buffer, data.byteOffset, 128)
    const values = new Array<number>(16)
    for (let i = 0; i < 16; i++) {
      values[i] = view.getFloat64(i * 8, true)
    }
    const matrix = new AcGeMatrix3d().fromArray(values)
    matrix.transpose()
    this.pushComposedMatrix(matrix)
  }

  /**
   * Parses a {@link AcDbProxyGraphicType.PushMatrix2} chunk (OCS normal -> WCS).
   *
   * A degenerate normal pushes an identity matrix so the matching
   * {@link AcDbProxyGraphicType.PopMatrix} stays balanced.
   *
   * @param data - Chunk payload containing the plane normal vertex.
   */
  private pushMatrix2(data: Uint8Array) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const normal = bs.readVertex()
    const normalVec = vectorFromLike(vertexTuple(normal))
    if (
      !Number.isFinite(normalVec.lengthSq()) ||
      normalVec.lengthSq() < 1e-24
    ) {
      this.pushComposedMatrix(new AcGeMatrix3d())
      return
    }
    const matrix = new AcGeMatrix3d().setFromExtrusionDirection(
      normalVec.normalize()
    )
    this.pushComposedMatrix(matrix)
  }

  /**
   * Pops the top matrix from the transform stack when the stack is non-empty.
   */
  private popMatrix() {
    if (this._matrices.length > 0) {
      this._matrices.pop()
    }
  }

  /**
   * Reads a vertex list from a polyline-style chunk.
   *
   * @param data - Chunk payload beginning with a vertex count.
   * @param loadNormal - When `true`, the final vertex is interpreted as a normal vector.
   * @returns Decoded vertices and the extracted normal (defaults to Z axis).
   *   An empty list is returned when the count exceeds the safety bound.
   */
  private loadVertices(data: Uint8Array, loadNormal: boolean) {
    const bs = new AcDbProxyGraphicByteStream(data)
    let count = bs.readLong()
    if (loadNormal) {
      count += 1
    }
    if (count > MAX_CHUNK_VERTICES) {
      return { vertices: [] as AcGePoint3d[], normal: Z_AXIS }
    }
    const vertices: AcGePoint3d[] = []
    while (count > 0) {
      const [x, y, z] = bs.readVertex()
      if (loadNormal && count === 1) {
        return {
          vertices,
          normal: this.transformVector({ x, y, z })
        }
      }
      vertices.push(this.transformPoint({ x, y, z }))
      count -= 1
    }
    return { vertices, normal: Z_AXIS }
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Circle} chunk.
   *
   * `center` in ODA proxy graphics is already in WCS; radius scales with the
   * active matrix transform in the circle's plane.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload.
   */
  private drawCircle(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const center = bs.readVertex()
    const radius = bs.readFloat()
    const rawNormal = vectorFromLike(vertexTuple(bs.readVertex()))
    if (!(radius > 0) || !Number.isFinite(radius)) return

    const unitNormal =
      rawNormal.lengthSq() >= 1e-24 ? rawNormal.clone().normalize() : Z_AXIS
    const inPlaneRef = acgeGetOcsReferenceVector(unitNormal)
    const scaledRef = this.transformLinearVector(
      inPlaneRef.clone().multiplyScalar(radius)
    )
    const scaledRadius = scaledRef.length()
    if (!(scaledRadius > 0) || !Number.isFinite(scaledRadius)) return

    const normalVec = this.transformVector(unitNormal)
    const centerPoint = this.transformPoint(center)
    const refVec =
      scaledRef.lengthSq() >= 1e-24
        ? scaledRef.normalize()
        : acgeGetOcsReferenceVector(normalVec)
    const arc = new AcGeCircArc3d(
      centerPoint,
      scaledRadius,
      0,
      TAU,
      normalVec,
      refVec
    )
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.circularArc(arc))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Circle3P} chunk in arbitrary 3D planes.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload containing three perimeter points.
   */
  private drawCircle3P(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const p1 = this.transformPoint(bs.readVertex())
    const p2 = this.transformPoint(bs.readVertex())
    const p3 = this.transformPoint(bs.readVertex())
    const circle = computeCircumcircle3d(p1, p2, p3)
    if (!circle) return
    const refVec = acgeGetOcsReferenceVector(circle.normal)
    const arc = new AcGeCircArc3d(
      circle.center,
      circle.radius,
      0,
      TAU,
      circle.normal,
      refVec
    )
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.circularArc(arc))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.CircularArc} chunk, preserving
   * radius scaling and mirror orientation under the active matrix stack.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload.
   */
  private drawCircularArc(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const center = bs.readVertex()
    const radius = bs.readFloat()
    const rawNormal = vectorFromLike(vertexTuple(bs.readVertex()))
    const rawStart = vectorFromLike(vertexTuple(bs.readVertex()))
    const sweepAngle = bs.readFloat()
    if (
      !(radius > 0) ||
      !Number.isFinite(radius) ||
      !Number.isFinite(sweepAngle)
    ) {
      return
    }

    const unitNormal =
      rawNormal.lengthSq() >= 1e-24 ? rawNormal.clone().normalize() : Z_AXIS
    const u0 =
      rawStart.lengthSq() >= 1e-24
        ? rawStart.clone().normalize()
        : acgeGetOcsReferenceVector(unitNormal)
    const v0 = new AcGeVector3d().crossVectors(unitNormal, u0)
    if (v0.lengthSq() < 1e-24) return
    v0.normalize()

    const uPrime = this.transformLinearVector(u0.clone().multiplyScalar(radius))
    const vPrime = this.transformLinearVector(v0.clone().multiplyScalar(radius))
    const scaledRadius = uPrime.length()
    if (!(scaledRadius > 0) || !Number.isFinite(scaledRadius)) return

    const nPrime = new AcGeVector3d().crossVectors(uPrime, vPrime)
    const normalVec =
      nPrime.lengthSq() >= 1e-24
        ? nPrime.normalize()
        : this.transformVector(unitNormal)
    const refVec = uPrime.normalize()

    const arc = new AcGeCircArc3d(
      this.transformPoint(center),
      scaledRadius,
      0,
      sweepAngle,
      normalVec,
      refVec
    )
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.circularArc(arc))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.CircularArc3P} chunk, honoring the
   * exact CW/CCW sweep from `p1` through `p2` to `p3` in any 3D plane.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload containing start, middle, and end points.
   */
  private drawCircularArc3P(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const p1 = this.transformPoint(bs.readVertex())
    const p2 = this.transformPoint(bs.readVertex())
    const p3 = this.transformPoint(bs.readVertex())
    const circle = computeCircumcircle3d(p1, p2, p3)
    if (!circle) return

    const e1 = new AcGeVector3d().subVectors(p1, circle.center).normalize()
    const e2 = new AcGeVector3d().crossVectors(circle.normal, e1).normalize()
    const r3 = new AcGeVector3d().subVectors(p3, circle.center)
    let sweep = Math.atan2(r3.dot(e2), r3.dot(e1))
    if (sweep <= 0) {
      sweep += TAU
    }

    const arc = new AcGeCircArc3d(
      circle.center,
      circle.radius,
      0,
      sweep,
      circle.normal,
      e1
    )
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.circularArc(arc))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.EllipticArc} chunk with matrix
   * axis scaling applied.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload.
   */
  private drawEllipticArc(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const center = this.transformPoint(bs.readVertex())
    const rawExtrusion = vectorFromLike(vertexTuple(bs.readVertex()))
    const majorAxisLength = bs.readFloat()
    const minorAxisLength = bs.readFloat()
    const startParam = bs.readFloat()
    const endParam = bs.readFloat()
    const majorAxisAngle = bs.readFloat()
    if (!(majorAxisLength > 0) || !(minorAxisLength >= 0)) return

    const unitExtrusion =
      rawExtrusion.lengthSq() >= 1e-24
        ? rawExtrusion.clone().normalize()
        : Z_AXIS
    const majorWcs = acgeTransformOcsPointToWcs(
      {
        x: Math.cos(majorAxisAngle) * majorAxisLength,
        y: Math.sin(majorAxisAngle) * majorAxisLength,
        z: 0
      },
      unitExtrusion
    )
    const minorWcs = acgeTransformOcsPointToWcs(
      {
        x: -Math.sin(majorAxisAngle) * minorAxisLength,
        y: Math.cos(majorAxisAngle) * minorAxisLength,
        z: 0
      },
      unitExtrusion
    )

    const transformedMajor = this.transformLinearVector(majorWcs)
    const transformedMinor = this.transformLinearVector(minorWcs)
    const scaledMajorLen = transformedMajor.length()
    const scaledMinorLen = transformedMinor.length()
    if (!(scaledMajorLen > 0)) return

    const crossNormal = new AcGeVector3d().crossVectors(
      transformedMajor,
      transformedMinor
    )
    const extrusion =
      crossNormal.lengthSq() >= 1e-24
        ? crossNormal.normalize()
        : this.transformVector(unitExtrusion)

    const ellipse = new AcGeEllipseArc3d(
      center,
      extrusion,
      transformedMajor,
      scaledMajorLen,
      scaledMinorLen,
      startParam,
      endParam
    )
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.ellipticalArc(ellipse))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Polyline} or
   * {@link AcDbProxyGraphicType.PolylineWithNormals} chunk.
   *
   * A single vertex is rendered as a point entity using database `pdmode` and
   * `pdsize` settings when available.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload.
   * @param loadNormal - When `true`, the final vertex stores the polyline normal.
   */
  private drawPolyline(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array,
    loadNormal: boolean
  ) {
    const { vertices } = this.loadVertices(data, loadNormal)
    if (vertices.length === 0) return
    if (vertices.length === 1) {
      this.applyTraits(renderer, false)
      const pdmode = this._database?.pdmode ?? 0
      const pdsize = this._database?.pdsize ?? 0
      this.pushEntity(
        entities,
        renderer.point(vertices[0], {
          displayMode: pdmode,
          displaySize: pdsize
        })
      )
      return
    }
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.lines(vertices))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Polygon} chunk.
   *
   * While {@link AcDbProxyGraphicType.AttributeFill} is `kAcGiFillAlways` and
   * the polygon has at least three vertices, a solid filled area is emitted;
   * otherwise the polygon outline is drawn as a closed polyline.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload.
   */
  private drawPolygon(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const { vertices } = this.loadVertices(data, false)
    if (vertices.length < 2) return
    if (this._fill && vertices.length >= 3) {
      const polyline = new AcGePolyline2d(
        vertices.map(vertex => ({ x: vertex.x, y: vertex.y })),
        true
      )
      const area = new AcGeArea2d()
      area.add(polyline)
      this.applyTraits(renderer, true)
      this.pushEntity(entities, renderer.area(area))
      return
    }
    const closed = [...vertices, vertices[0]]
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.lines(closed))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Mesh} chunk (`rows × columns` grid).
   *
   * When fill is active, each grid cell is emitted as a filled quad; otherwise
   * the row and column polylines are drawn as a wireframe.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload containing row/column counts and grid vertices.
   */
  private drawMesh(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const rows = bs.readLong()
    const cols = bs.readLong()
    const total = rows * cols
    if (rows < 2 || cols < 2 || total > MAX_CHUNK_VERTICES) return

    const grid: AcGePoint3d[] = []
    for (let i = 0; i < total; i++) {
      grid.push(this.transformPoint(bs.readVertex()))
    }

    if (this._fill) {
      const area = new AcGeArea2d()
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const p00 = grid[r * cols + c]
          const p01 = grid[r * cols + c + 1]
          const p11 = grid[(r + 1) * cols + c + 1]
          const p10 = grid[(r + 1) * cols + c]
          area.add(
            new AcGePolyline2d(
              [
                { x: p00.x, y: p00.y },
                { x: p01.x, y: p01.y },
                { x: p11.x, y: p11.y },
                { x: p10.x, y: p10.y }
              ],
              true
            )
          )
        }
      }
      this.applyTraits(renderer, true)
      this.pushEntity(entities, renderer.area(area))
      return
    }

    this.applyTraits(renderer, false)
    for (let r = 0; r < rows; r++) {
      const rowPts: AcGePoint3d[] = []
      for (let c = 0; c < cols; c++) {
        rowPts.push(grid[r * cols + c])
      }
      this.pushEntity(entities, renderer.lines(rowPts))
    }
    for (let c = 0; c < cols; c++) {
      const colPts: AcGePoint3d[] = []
      for (let r = 0; r < rows; r++) {
        colPts.push(grid[r * cols + c])
      }
      this.pushEntity(entities, renderer.lines(colPts))
    }
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.LwPolyline} chunk.
   *
   * Reads the complete DWG `LWPOLYLINE` bit-field layout (`constWidth`,
   * `elevation`, `thickness`, `normal`, `bulges`, `vertexIds` on AC1024+,
   * and `widths`), expanding bulge arc segments and transforming from OCS.
   * Widths are consumed but not rendered.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Bit-packed chunk payload.
   */
  private drawLwPolyline(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicBitStream(
      data,
      this._dxfversion,
      this._encoding
    )
    let elevation = 0
    let thickness = 0
    let normalVec = Z_AXIS
    bs.readUnsignedLong()
    const flag = bs.readBitShort() as number
    if (flag & 4) {
      bs.readBitDouble() // constWidth
    }
    if (flag & 8) {
      elevation = bs.readBitDouble() as number
    }
    if (flag & 2) {
      thickness = bs.readBitDouble() as number
    }
    if (flag & 1) {
      const nx = bs.readBitDouble() as number
      const ny = bs.readBitDouble() as number
      const nz = bs.readBitDouble() as number
      const candidate = new AcGeVector3d(nx, ny, nz)
      if (candidate.lengthSq() >= 1e-24) {
        normalVec = candidate.normalize()
      }
    }

    const isClosed = (flag & 512) !== 0
    const numPoints = bs.readBitLong() as number
    if (numPoints <= 0 || numPoints > MAX_CHUNK_VERTICES) return

    const numBulges = flag & 16 ? (bs.readBitLong() as number) : 0
    const numVertexIds =
      this._dxfversion >= 'AC1024' && flag & 1024
        ? (bs.readBitLong() as number)
        : 0
    const numWidths = flag & 32 ? (bs.readBitLong() as number) : 0

    const first = bs.readRawDouble(2) as [number, number]
    const vertices2d: AcGePolyline2dVertex[] = [
      { x: first[0], y: first[1], bulge: 0 }
    ]
    let prevX = first[0]
    let prevY = first[1]
    for (let i = 1; i < numPoints; i++) {
      const x =
        this._dxfversion < 'AC1015'
          ? (bs.readFloat() as number)
          : (bs.readBitDoubleDefault(1, prevX) as number)
      const y =
        this._dxfversion < 'AC1015'
          ? (bs.readFloat() as number)
          : (bs.readBitDoubleDefault(1, prevY) as number)
      prevX = x
      prevY = y
      vertices2d.push({ x, y, bulge: 0 })
    }

    let hasNonZeroBulge = false
    for (let i = 0; i < numBulges; i++) {
      const b = bs.readBitDouble() as number
      if (i < vertices2d.length) {
        vertices2d[i].bulge = b
        if (b !== 0) hasNonZeroBulge = true
      }
    }
    for (let i = 0; i < numVertexIds; i++) {
      bs.readBitLong()
    }
    for (let i = 0; i < numWidths; i++) {
      bs.readBitDouble()
      bs.readBitDouble()
    }

    let sampled2d: Array<{ x: number; y: number }>
    if (hasNonZeroBulge && vertices2d.length >= 2) {
      const poly2d = new AcGePolyline2d(vertices2d, isClosed)
      sampled2d = poly2d.tessellate()
    } else {
      sampled2d = vertices2d.map(v => ({ x: v.x, y: v.y }))
      if (isClosed && sampled2d.length > 1) {
        sampled2d.push({ x: sampled2d[0].x, y: sampled2d[0].y })
      }
    }

    const savedThickness = this._thickness
    if (thickness !== 0) {
      this._thickness = thickness
    }

    const wcsVertices = sampled2d.map(pt => {
      const wcs = normalVec.equals(Z_AXIS)
        ? { x: pt.x, y: pt.y, z: elevation }
        : acgeTransformOcsPointToWcs(
            { x: pt.x, y: pt.y, z: elevation },
            normalVec
          )
      return this.transformPoint(wcs)
    })

    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.lines(wcsVertices))
    this._thickness = savedThickness
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Shell} chunk.
   *
   * Positive face counts start an outer face loop; negative face counts define
   * hole loops inside the preceding face. When `_fill` is active, faces (with
   * their holes) are emitted via `renderer.area`; otherwise each loop is drawn
   * as its own closed polyline without bogus cross-face segments.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload containing vertices and face index lists.
   */
  private drawShell(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const totalVertexCount = bs.readLong()
    if (totalVertexCount <= 0 || totalVertexCount > MAX_CHUNK_VERTICES) return
    const vertices: AcGePoint3d[] = []
    for (let i = 0; i < totalVertexCount; i++) {
      const [x, y, z] = bs.readVertex()
      vertices.push(this.transformPoint({ x, y, z }))
    }

    const faceEntryCount = bs.readLong()
    const loops: Array<{ isHole: boolean; pts: AcGePoint3d[] }> = []
    let readCount = 0
    while (readCount < faceEntryCount && bs.hasData) {
      const signedCount = bs.readSignedLong()
      const edgeCount = Math.abs(signedCount)
      readCount += 1 + edgeCount
      if (edgeCount === 0 || edgeCount > MAX_CHUNK_VERTICES) break
      const faceVertices: AcGePoint3d[] = []
      for (let i = 0; i < edgeCount; i++) {
        const idx = bs.readLong()
        if (idx < vertices.length) {
          faceVertices.push(vertices[idx])
        }
      }
      if (faceVertices.length >= 3) {
        loops.push({ isHole: signedCount < 0, pts: faceVertices })
      }
    }
    if (loops.length === 0) return

    if (this._fill) {
      this.applyTraits(renderer, true)
      let currentArea: AcGeArea2d | undefined
      for (const loop of loops) {
        const poly = new AcGePolyline2d(
          loop.pts.map(p => ({ x: p.x, y: p.y })),
          true
        )
        if (!loop.isHole || !currentArea) {
          if (currentArea) {
            this.pushEntity(entities, renderer.area(currentArea))
          }
          currentArea = new AcGeArea2d()
          currentArea.add(poly)
        } else {
          currentArea.add(poly)
        }
      }
      if (currentArea) {
        this.pushEntity(entities, renderer.area(currentArea))
      }
      return
    }

    this.applyTraits(renderer, false)
    for (const loop of loops) {
      this.pushEntity(entities, renderer.lines([...loop.pts, loop.pts[0]]))
    }
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Text} or
   * {@link AcDbProxyGraphicType.UnicodeText} chunk.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload.
   * @param unicode - When `true`, text is decoded as UTF-16LE.
   */
  private drawText(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array,
    unicode: boolean
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const rawInsert = bs.readVertex()
    const rawNormal = bs.readVertex()
    const rawDirection = bs.readVertex()
    const [height, widthFactor, obliqueAngle] = bs.readStruct<
      [number, number, number]
    >([8, 8, 8])
    const text = unicode
      ? bs.readPaddedUnicodeString()
      : bs.readPaddedString(this._encoding)
    this.drawTextPrimitive(renderer, entities, {
      rawInsert,
      rawNormal,
      rawDirection,
      text,
      height,
      widthFactor,
      obliqueAngle,
      raw: false
    })
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Text2} or
   * {@link AcDbProxyGraphicType.UnicodeText2} chunk.
   *
   * Optional trailing style fields (backwards, upside-down, vertical,
   * underline, overline, font and big-font files) are read when present.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload with extended text header fields.
   * @param unicode - When `true`, text is decoded as UTF-16LE.
   */
  private drawText2(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array,
    unicode: boolean
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const rawInsert = bs.readVertex()
    const rawNormal = bs.readVertex()
    const rawDirection = bs.readVertex()
    const text = unicode
      ? bs.readPaddedUnicodeString()
      : bs.readPaddedString(this._encoding)
    bs.readSignedLong() // ignoreLengthOfString
    const rawFlag = bs.readSignedLong() !== 0
    const [height, widthFactor, obliqueAngle] = bs.readStruct<
      [number, number, number]
    >([8, 8, 8])
    bs.readFloat() // trackingPercent

    let isBackwards = false
    let isUpsideDown = false
    let isVertical = false
    let isOverlined = false
    let isUnderlined = false
    let fontFile = ''
    let bigFontFile = ''

    try {
      if (bs.hasData) isBackwards = bs.readLong() !== 0
      if (bs.hasData) isUpsideDown = bs.readLong() !== 0
      if (bs.hasData) isVertical = bs.readLong() !== 0
      if (bs.hasData) isOverlined = bs.readLong() !== 0
      if (bs.hasData) isUnderlined = bs.readLong() !== 0
      if (bs.hasData) {
        fontFile = unicode
          ? bs.readPaddedUnicodeString()
          : bs.readPaddedString(this._encoding)
      }
      if (bs.hasData) {
        bigFontFile = unicode
          ? bs.readPaddedUnicodeString()
          : bs.readPaddedString(this._encoding)
      }
    } catch {
      // Optional trailing style fields omitted by writer; keep defaults.
    }

    this.drawTextPrimitive(renderer, entities, {
      rawInsert,
      rawNormal,
      rawDirection,
      text,
      height,
      widthFactor,
      obliqueAngle,
      raw: rawFlag,
      isBackwards,
      isUpsideDown,
      isVertical,
      isOverlined,
      isUnderlined,
      fontFile,
      bigFontFile
    })
  }

  /**
   * Emits a proxy-graphic text command as an {@link AcGiRenderer.mtext} entity.
   *
   * Placement vectors are transformed by the active matrix stack here, so text
   * height, width factor, and rotation follow any scaling in the stack.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param options - Parsed text placement and formatting values.
   */
  private drawTextPrimitive(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    options: {
      /** Text insertion point in proxy-graphic coordinates (before the matrix stack). */
      rawInsert: [number, number, number]
      /** Text plane normal in proxy-graphic coordinates. */
      rawNormal: [number, number, number]
      /** Text baseline direction in proxy-graphic coordinates. */
      rawDirection: [number, number, number]
      /** Literal text content. */
      text: string
      /** Text height in drawing units. */
      height: number
      /** Relative X scale factor. */
      widthFactor: number
      /** Oblique angle in radians. */
      obliqueAngle: number
      /** When `true`, `%%` control codes are not translated. */
      raw: boolean
      /** Mirrors the text in X (text generation flag `2`). */
      isBackwards?: boolean
      /** Mirrors the text in Y (text generation flag `4`). */
      isUpsideDown?: boolean
      /** Lays out characters top to bottom. */
      isVertical?: boolean
      /** Overlines the whole string. */
      isOverlined?: boolean
      /** Underlines the whole string. */
      isUnderlined?: boolean
      /** SHX/TTF font file name; defaults to `txt`. */
      fontFile?: string
      /** SHX big-font file name. */
      bigFontFile?: string
    }
  ) {
    if (!options.text || !(options.height > 0)) return

    const insert = this.transformPoint(options.rawInsert)
    const normalVec = vectorFromLike(vertexTuple(options.rawNormal))
    const unitNormal =
      normalVec.lengthSq() >= 1e-24 ? normalVec.clone().normalize() : Z_AXIS
    const dirVec = vectorFromLike(vertexTuple(options.rawDirection))
    const unitDir =
      dirVec.lengthSq() >= 1e-24
        ? dirVec.clone().normalize()
        : acgeGetOcsReferenceVector(unitNormal)
    const unitUp = new AcGeVector3d().crossVectors(unitNormal, unitDir)
    if (unitUp.lengthSq() >= 1e-24) {
      unitUp.normalize()
    } else {
      unitUp.set(0, 1, 0)
    }

    const transformedDir = this.transformLinearVector(unitDir)
    const transformedUp = this.transformLinearVector(unitUp)
    const xScale = transformedDir.length()
    const yScale = transformedUp.length()

    const effectiveHeightScale =
      yScale > 1e-12 ? yScale : xScale > 1e-12 ? xScale : 1
    const height = options.height * effectiveHeightScale
    let widthFactor =
      options.widthFactor *
      (xScale > 1e-12 && yScale > 1e-12 ? xScale / yScale : 1)
    let rotation =
      xScale > 1e-12 ? Math.atan2(transformedDir.y, transformedDir.x) : 0

    if (options.isBackwards) {
      widthFactor = -widthFactor
    }
    if (options.isUpsideDown) {
      rotation += Math.PI
      widthFactor = -widthFactor
    }

    const formattedText = formatProxyTextForMText(options.text, {
      raw: options.raw,
      isUnderlined: options.isUnderlined,
      isOverlined: options.isOverlined
    })

    let textGenerationFlag = 0
    if (options.isBackwards) textGenerationFlag |= 2
    if (options.isUpsideDown) textGenerationFlag |= 4

    const mtextData: AcGiMTextData = {
      text: formattedText,
      height,
      width: Infinity,
      widthFactor,
      position: insert,
      rotation,
      drawingDirection: options.isVertical
        ? AcGiMTextFlowDirection.TOP_TO_BOTTOM
        : AcGiMTextFlowDirection.BOTTOM_TO_TOP,
      attachmentPoint: AcGiMTextAttachmentPoint.BaselineLeft
    }
    const style: AcGiTextStyle = {
      name: DEFAULT_TEXT_STYLE,
      standardFlag: options.isVertical ? 4 : 0,
      fixedTextHeight: 0,
      widthFactor,
      // Unlike the rotation above, renderers take the oblique angle in degrees.
      obliqueAngle: (options.obliqueAngle * 180) / Math.PI,
      textGenerationFlag,
      lastHeight: height,
      font: options.fontFile?.trim() || 'txt',
      bigFont: options.bigFontFile?.trim() || ''
    }
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.mtext(mtextData, style))
  }

  /**
   * Renders an {@link AcDbProxyGraphicType.Xline} or
   * {@link AcDbProxyGraphicType.Ray} chunk as a long finite segment.
   *
   * @param renderer - Target graphics renderer.
   * @param entities - Accumulator for emitted drawable entities.
   * @param data - Chunk payload containing two defining points.
   * @param isRay - When `true`, the line starts at the first point and extends
   *   through the second; otherwise it extends in both directions.
   */
  private drawXline(
    renderer: AcGiRenderer,
    entities: AcGiEntity[],
    data: Uint8Array,
    isRay: boolean
  ) {
    const bs = new AcDbProxyGraphicByteStream(data)
    const start = this.transformPoint(bs.readVertex())
    const other = this.transformPoint(bs.readVertex())
    const direction = new AcGeVector3d().subVectors(other, start)
    if (direction.lengthSq() === 0) return
    const unitDir = direction.normalize()
    const far = 1e6
    const end = isRay
      ? start.clone()
      : start.clone().sub(unitDir.clone().multiplyScalar(far))
    const farEnd = other.clone().add(unitDir.clone().multiplyScalar(far))
    this.applyTraits(renderer, false)
    this.pushEntity(entities, renderer.lines([end, farEnd]))
  }
}

/**
 * Loads proxy-graphic bytes from DXF group codes **160** and **310**.
 *
 * Chunks are concatenated in order (hex strings and/or `Uint8Array`) and
 * optionally truncated to the declared byte length from group code **160**.
 *
 * @param length - Expected byte length from group code **160**.
 * @param chunks - One or more hexadecimal strings or binary chunks from
 *   group code **310**.
 * @returns Decoded bytes, or `undefined` when no chunks are supplied.
 */
export function acdbLoadProxyGraphicFromDxf(
  length?: number,
  chunks?: Array<string | Uint8Array>
): Uint8Array | undefined {
  if (!chunks?.length) {
    return undefined
  }
  const bytes = acdbCombineDxfBinaryChunks(chunks)
  if (length != null && length > 0 && bytes.length >= length) {
    return bytes.subarray(0, length)
  }
  return bytes
}
