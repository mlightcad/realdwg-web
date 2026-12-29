import {
  AcGeBox3d,
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePoint3d,
  AcGePoint3dLike,
  AcGePolyline2d
} from '@mlightcad/geometry-engine'
import {
  AcGiEntity,
  AcGiMTextAttachmentPoint,
  AcGiRenderer
} from '@mlightcad/graphic-interface'

import { AcDbArc } from '../AcDbArc.js'
import { AcDbBlockReference } from '../AcDbBlockReference.js'
import { AcDbCircle } from '../AcDbCircle.js'
import { AcDbEntity } from '../AcDbEntity.js'
import {
  AcDbEntityProperties,
  AcDbEntityPropertyGroup,
  AcDbEntityPropertyType,
  AcDbEntityRuntimeProperty
} from '../AcDbEntityProperties.js'
import { AcDbHatch, AcDbHatchPatternType } from '../AcDbHatch.js'
import { AcDbMText } from '../AcDbMText.js'
import {
  acdbOffsetVertexPathAsPolyline,
  AcDbPolyline
} from '../AcDbPolyline.js'
import { AcDbProxyEntity } from '../AcDbProxyEntity.js'
import {
  AcDbText,
  AcDbTextHorizontalMode,
  AcDbTextVerticalMode
} from '../AcDbText.js'

export type AcDbTchPropertyValue = string | number | boolean

export type AcDbTchPropertyRecord = Readonly<
  Record<string, AcDbTchPropertyValue>
>

export interface AcDbTchBulgeVertexLike {
  readonly x: number
  readonly y: number
  readonly z?: number
  readonly bulge?: number
}

export interface AcDbTchPolylineLoopLike {
  readonly vertices: readonly AcDbTchBulgeVertexLike[]
  readonly closed?: boolean
  readonly filled?: boolean
}

export interface AcDbTchCircleLike {
  readonly center: AcGePoint3dLike
  readonly radius: number
  readonly startAngle?: number
  readonly endAngle?: number
  readonly filled?: boolean
}

export interface AcDbTchLabelLike {
  readonly text: string
  readonly position: AcGePoint3dLike
  readonly height: number
  readonly widthFactor?: number
  readonly rotation?: number
  readonly horizontalMode?: number
  readonly verticalMode?: number
  readonly styleName?: string
}

export interface AcDbTchBlockRefLike {
  readonly blockName: string
  readonly position: AcGePoint3dLike
  readonly scaleX: number
  readonly scaleY: number
  readonly scaleZ: number
  readonly rotation: number
}

const IDENTITY_MATRIX = /*@__PURE__*/ new AcGeMatrix3d()

/** Palette enum labels for Tianzheng `TCH_*` kinds. */
const TCH_KIND_OPTIONS: { label: string; value: string }[] = [
  { label: 'TchKindText', value: 'TCH_TEXT' },
  { label: 'TchKindMText', value: 'TCH_MTEXT' },
  { label: 'TchKindMTextNew', value: 'TCH_MTEXTNEW' },
  { label: 'TchKindDrawingName', value: 'TCH_DRAWINGNAME' },
  { label: 'TchKindPipeText', value: 'TCH_PIPETEXT' },
  { label: 'TchKindWall', value: 'TCH_WALL' },
  { label: 'TchKindCurtainWall', value: 'TCH_CURTAIN_WALL' },
  { label: 'TchKindWallPatch', value: 'TCH_WALL_PATCH' },
  { label: 'TchKindOpening', value: 'TCH_OPENING' },
  { label: 'TchKindCornerWindow', value: 'TCH_CORNER_WINDOW' },
  { label: 'TchKindSpace', value: 'TCH_SPACE' },
  { label: 'TchKindSheet', value: 'TCH_SHEET' },
  { label: 'TchKindColumn', value: 'TCH_COLUMN' },
  { label: 'TchKindRectStair', value: 'TCH_RECTSTAIR' },
  { label: 'TchKindParallelStair', value: 'TCH_PARALLELSTAIR' },
  { label: 'TchKindMultiStair', value: 'TCH_MULTISTAIR' },
  { label: 'TchKindCrossStair', value: 'TCH_CROSSSTAIR' },
  { label: 'TchKindLineStair', value: 'TCH_LINESTAIR' },
  { label: 'TchKindArcStair', value: 'TCH_ARCSTAIR' },
  { label: 'TchKindMountRoof', value: 'TCH_MOUNTROOF' },
  { label: 'TchKindSlopeRoof', value: 'TCH_SLOPEROOF' },
  { label: 'TchKindSlab', value: 'TCH_SLAB' },
  { label: 'TchKindBalcony', value: 'TCH_BALCONY' },
  { label: 'TchKindHandrail', value: 'TCH_HANDRAIL' },
  { label: 'TchKindApron', value: 'TCH_APRON' },
  { label: 'TchKindStep', value: 'TCH_STEP' },
  { label: 'TchKindBlockInsert', value: 'TCH_BLOCK_INSERT' },
  { label: 'TchKindRect', value: 'TCH_RECT' },
  { label: 'TchKindDimension', value: 'TCH_DIMENSION' },
  { label: 'TchKindDimension2', value: 'TCH_DIMENSION2' },
  { label: 'TchKindRadiusDim', value: 'TCH_RADIUSDIM' },
  { label: 'TchKindElevation', value: 'TCH_ELEVATION' },
  { label: 'TchKindDrawingIndex', value: 'TCH_DRAWINGINDEX' },
  { label: 'TchKindArrow', value: 'TCH_ARROW' },
  { label: 'TchKindCut', value: 'TCH_CUT' },
  { label: 'TchKindSymbSection', value: 'TCH_SYMB_SECTION' },
  { label: 'TchKindIndexPointer', value: 'TCH_INDEXPOINTER' },
  { label: 'TchKindMultiLeader', value: 'TCH_MULTILEADER' },
  { label: 'TchKindComposing', value: 'TCH_COMPOSING' },
  { label: 'TchKindAxisLabel', value: 'TCH_AXIS_LABEL' },
  { label: 'TchKindAxis', value: 'TCH_AXIS' },
  { label: 'TchKindRupture', value: 'TCH_RUPTURE' },
  { label: 'TchKindNorthThumb', value: 'TCH_NORTHTHUMB' },
  { label: 'TchKindCoord', value: 'TCH_COORD' },
  { label: 'TchKindPathArray', value: 'TCH_PATH_ARRAY' },
  { label: 'TchKindModi', value: 'TCH_MODI' },
  { label: 'TchKindErrorMsg', value: 'TCH_ERRORMSG' },
  { label: 'TchKindPipe', value: 'TCH_PIPE' },
  { label: 'TchKindPipeFitting', value: 'TCH_PIPEFITTING' },
  { label: 'TchKindPipeValve', value: 'TCH_PIPEVALVE' },
  { label: 'TchKindVPipeDim', value: 'TCH_VPIPEDIM' },
  { label: 'TchKindPipeMultDim', value: 'TCH_PIPEMULTDIM' },
  { label: 'TchKindFloorPipe', value: 'TCH_FLOORPIPE' },
  { label: 'TchKindDoubleLinePipe', value: 'TCH_DOUBLELINEPIPE' },
  { label: 'TchKindHvacDuct', value: 'TCH_DBHVACDUCT' },
  { label: 'TchKindHvacFitting', value: 'TCH_DBHFITTING' },
  { label: 'TchKindHvacEquipment', value: 'TCH_DBHEQUIPMENT' },
  { label: 'TchKindHvacDimension', value: 'TCH_HVACDIMENSION' },
  { label: 'TchKindEquipment', value: 'TCH_EQUIPMENT' },
  { label: 'TchKindCableTray', value: 'TCH_CABLETRY' },
  { label: 'TchKindElectricalFitting', value: 'TCH_EFITTING' },
  { label: 'TchKindTrench', value: 'TCH_TRENCH' },
  { label: 'TchKindTrenchFitting', value: 'TCH_TRENCHFITTING' },
  { label: 'TchKindWireDim', value: 'TCH_WIREDIM2' },
  { label: 'TchKindRadiator', value: 'TCH_RADIATOR' },
  { label: 'TchKindPump', value: 'TCH_PUMP' },
  { label: 'TchKindWaterTank', value: 'TCH_WATERTANK' },
  { label: 'TchKindFireExtinguisher', value: 'TCH_FIRE_EXTINGUISHER' },
  { label: 'TchKindWell', value: 'TCH_WELL' },
  { label: 'TchKindCustom', value: 'TCH_CUSTOM' }
]

/**
 * Builds an {@link AcDbPolyline} from a 2D bulge-capable vertex list.
 */
export function acdbCreateTchPolylineEntity(
  loop: AcDbTchPolylineLoopLike,
  elevation = 0
): AcDbPolyline | undefined {
  if (loop.vertices.length < 2) return undefined
  const poly = new AcDbPolyline()
  for (let i = 0; i < loop.vertices.length; i++) {
    const v = loop.vertices[i]!
    poly.addVertexAt(i, new AcGePoint2d(v.x, v.y), v.bulge ?? 0)
  }
  poly.closed = loop.closed === true
  if (elevation !== 0) {
    poly.elevation = elevation
  }
  return poly
}

/**
 * Builds a solid-filled {@link AcDbHatch} from a closed 2D bulge-capable loop.
 */
export function acdbCreateTchSolidHatchEntity(
  loop: AcDbTchPolylineLoopLike,
  elevation = 0
): AcDbHatch | undefined {
  if (loop.vertices.length < 3) return undefined
  const hatch = new AcDbHatch()
  hatch.patternType = AcDbHatchPatternType.Predefined
  hatch.patternName = 'SOLID'
  hatch.isSolidFill = true
  hatch.elevation = elevation

  const poly2d = new AcGePolyline2d(
    loop.vertices.map(v => ({ x: v.x, y: v.y, bulge: v.bulge ?? 0 })),
    true
  )
  hatch.add(poly2d)
  return hatch
}

/**
 * Offsets a bulge-capable 2D vertex path into an {@link AcDbPolyline}.
 */
export function acdbOffsetTchPath(
  vertices: readonly AcDbTchBulgeVertexLike[],
  closed: boolean,
  offsetDist: number,
  elevation = 0
): AcDbPolyline | null {
  if (vertices.length < 2) return null
  const hasBulge = vertices.some(v => Math.abs(v.bulge ?? 0) > 1e-6)
  let pts: AcGePoint2d[]
  if (hasBulge) {
    const poly2d = new AcGePolyline2d(
      vertices.map(v => ({ x: v.x, y: v.y, bulge: v.bulge ?? 0 })),
      closed
    )
    pts = poly2d.getPoints(16)
  } else {
    pts = vertices.map(v => new AcGePoint2d(v.x, v.y))
  }
  const poly = acdbOffsetVertexPathAsPolyline(pts, closed, offsetDist)
  if (poly && elevation !== 0) {
    poly.elevation = elevation
  }
  return poly
}

/**
 * Builds an {@link AcDbCircle} or {@link AcDbArc} from {@link AcDbTchCircleLike}.
 */
export function acdbCreateTchCircleOrArcEntity(
  spec: AcDbTchCircleLike
): AcDbEntity | undefined {
  if (!(spec.radius > 0) || !Number.isFinite(spec.radius)) return undefined
  const center = new AcGePoint3d(
    spec.center.x,
    spec.center.y,
    spec.center.z ?? 0
  )
  if (
    spec.startAngle !== undefined &&
    spec.endAngle !== undefined &&
    Math.abs(spec.endAngle - spec.startAngle) < Math.PI * 2 - 1e-5
  ) {
    return new AcDbArc(center, spec.radius, spec.startAngle, spec.endAngle)
  }
  return new AcDbCircle(center, spec.radius)
}

/**
 * Builds an {@link AcDbText} primitive for single-line Tianzheng labels.
 */
export function acdbCreateTchTextEntity(
  spec: AcDbTchLabelLike
): AcDbText | undefined {
  if (!spec.text || !(spec.height > 0)) return undefined
  const txt = new AcDbText()
  txt.textString = spec.text
  txt.height = spec.height
  txt.widthFactor = spec.widthFactor ?? 0.7
  txt.rotation = spec.rotation ?? 0
  if (spec.styleName) {
    txt.styleName = spec.styleName
  }
  const pos = new AcGePoint3d(
    spec.position.x,
    spec.position.y,
    spec.position.z ?? 0
  )
  txt.position = pos
  const hMode =
    (spec.horizontalMode as AcDbTextHorizontalMode | undefined) ??
    AcDbTextHorizontalMode.LEFT
  const vMode =
    (spec.verticalMode as AcDbTextVerticalMode | undefined) ??
    AcDbTextVerticalMode.BASELINE
  txt.horizontalMode = hMode
  txt.verticalMode = vMode
  if (
    hMode !== AcDbTextHorizontalMode.LEFT ||
    vMode !== AcDbTextVerticalMode.BASELINE
  ) {
    txt.alignmentPoint = pos.clone()
  }
  return txt
}

/**
 * Builds an {@link AcDbMText} primitive for multiline Tianzheng annotations.
 */
export function acdbCreateTchMTextEntity(options: {
  contents: string
  position: AcGePoint3dLike
  height: number
  width?: number
  rotation?: number
  attachmentPoint?: AcGiMTextAttachmentPoint
  lineSpacingFactor?: number
  styleName?: string
}): AcDbMText | undefined {
  if (!options.contents || !(options.height > 0)) return undefined
  const mt = new AcDbMText()
  mt.contents = options.contents
  mt.height = options.height
  mt.width = options.width ?? options.height * 16
  mt.location = new AcGePoint3d(
    options.position.x,
    options.position.y,
    options.position.z ?? 0
  )
  mt.rotation = options.rotation ?? 0
  mt.attachmentPoint =
    options.attachmentPoint ?? AcGiMTextAttachmentPoint.TopLeft
  if (options.lineSpacingFactor !== undefined) {
    mt.lineSpacingFactor = options.lineSpacingFactor
  }
  if (options.styleName) {
    mt.styleName = options.styleName
  }
  return mt
}

/**
 * Builds an {@link AcDbBlockReference} primitive for embedded block symbols.
 */
export function acdbCreateTchBlockRefEntity(
  spec: AcDbTchBlockRefLike
): AcDbBlockReference | undefined {
  if (!spec.blockName) return undefined
  const br = new AcDbBlockReference(spec.blockName)
  br.position = new AcGePoint3d(
    spec.position.x,
    spec.position.y,
    spec.position.z ?? 0
  )
  br.scaleFactors = new AcGePoint3d(
    spec.scaleX || 1,
    spec.scaleY || 1,
    spec.scaleZ || 1
  )
  br.rotation = spec.rotation || 0
  return br
}

/**
 * Base class for semantic Tianzheng (TArch / Tangent / `TCH_*`) custom entities.
 *
 * Extends {@link AcDbProxyEntity} so that:
 * 1. DXF export continues to serialize a standard `ACAD_PROXY_ENTITY` record.
 * 2. When `buildPrimitives()` produces native CAD primitives (`AcDbLine`,
 *    `AcDbPolyline`, `AcDbArc`, `AcDbText`, `AcDbMText`, `AcDbHatch`,
 *    `AcDbBlockReference`), `subWorldDraw`, `geometricExtents`, and `explode()`
 *    use those semantic primitives directly.
 * 3. If `buildPrimitives()` yields no primitives, `subWorldDraw` and
 *    `geometricExtents` automatically fall back to `AcDbProxyEntity`'s binary
 *    proxy graphics.
 */
export abstract class AcDbTchEntity extends AcDbProxyEntity {
  static override typeName: string = 'TchEntity'

  private _tchKind = 'TCH_CUSTOM'
  private _tchGenerationTag?: number
  private _objectScale = 100
  private _rawProperties?: AcDbTchPropertyRecord
  private _cachedPrimitives: AcDbEntity[] | null = null

  get tchKind(): string {
    return this._tchKind
  }

  set tchKind(value: string) {
    this._tchKind = value
  }

  get tchGenerationTag(): number | undefined {
    return this._tchGenerationTag
  }

  set tchGenerationTag(value: number | undefined) {
    this._tchGenerationTag = value
  }

  get objectScale(): number {
    return this._objectScale
  }

  set objectScale(value: number) {
    if (Number.isFinite(value) && value > 0) {
      this._objectScale = value
      this.invalidatePrimitives()
    }
  }

  get rawProperties(): AcDbTchPropertyRecord | undefined {
    return this._rawProperties
  }

  set rawProperties(value: AcDbTchPropertyRecord | undefined) {
    this._rawProperties = value ? { ...value } : undefined
  }

  /**
   * Clears cached primitives after a geometric or stylistic mutation.
   */
  invalidatePrimitives(): void {
    this._cachedPrimitives = null
  }

  /**
   * Builds non-database-resident WCS CAD primitives representing this
   * Tianzheng entity.
   */
  abstract buildPrimitives(): AcDbEntity[]

  protected getCachedPrimitives(): AcDbEntity[] {
    if (this._cachedPrimitives === null) {
      this._cachedPrimitives = this.buildPrimitives()
    }
    return this._cachedPrimitives
  }

  /** @inheritdoc */
  override get hasInlineByBlockColor(): boolean {
    return this.getCachedPrimitives().some(
      primitive => primitive.hasInlineByBlockColor
    )
  }

  protected preparePrimitiveForContext(primitive: AcDbEntity): AcDbEntity {
    const db = this.tryGetDatabase()
    if (db) {
      primitive.database = db
    }
    primitive.layer = this.layer
    primitive.color = this.color
    primitive.lineWeight = this.lineWeight
    primitive.lineType = this.lineType
    primitive.linetypeScale = this.linetypeScale
    primitive.transparency = this.transparency
    return primitive
  }

  override get geometricExtents(): AcGeBox3d {
    const primitives = this.getCachedPrimitives()
    if (primitives.length > 0) {
      const box = new AcGeBox3d()
      for (const p of primitives) {
        this.preparePrimitiveForContext(p)
        const ext = p.geometricExtents
        if (!ext.isEmpty()) {
          box.union(ext)
        }
      }
      if (!box.isEmpty()) {
        if (!this._worldTransform.equals(IDENTITY_MATRIX)) {
          box.applyMatrix4(this._worldTransform)
        }
        return box
      }
    }
    return this.getProxyGeometricExtents()
  }

  override subWorldDraw(
    renderer: AcGiRenderer,
    delay?: boolean
  ): AcGiEntity | undefined {
    const primitives = this.getCachedPrimitives()
    if (primitives.length > 0) {
      const drawables: AcGiEntity[] = []
      for (const p of primitives) {
        this.preparePrimitiveForContext(p)
        const d = p.subWorldDraw(renderer, delay)
        if (d) {
          // Handle-less glyph drawables are treated by renderers as shareable
          // linetype symbols placed by transform; identical labels would then
          // collapse onto the first one.
          d.objectId = this.objectId
          if (this.attrs.has('ownerId')) d.ownerId = this.ownerId
          d.layerName = this.layer
          drawables.push(d)
        }
      }
      if (drawables.length > 0) {
        const grouped =
          drawables.length === 1 ? drawables[0]! : renderer.group(drawables)
        if (!this._worldTransform.equals(IDENTITY_MATRIX)) {
          grouped.applyMatrix(this._worldTransform)
        }
        return grouped
      }
    }
    return super.subWorldDraw(renderer)
  }

  protected override subExplode(): AcDbEntity[] {
    const fresh = this.buildPrimitives()
    if (fresh.length === 0) return []
    const hasTransform = !this._worldTransform.equals(IDENTITY_MATRIX)
    return fresh.map(p => {
      p.setPropertiesFrom(this)
      if (hasTransform) {
        p.transformBy(this._worldTransform)
      }
      return p
    })
  }

  protected getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    return []
  }

  /** Read-only inspector property bound to a live getter. */
  protected tchProp(
    name: string,
    type: AcDbEntityPropertyType,
    get: () => unknown
  ): AcDbEntityRuntimeProperty {
    return {
      name,
      type,
      editable: false,
      accessor: { get }
    }
  }

  /** Read-only enum inspector property with palette option labels. */
  protected tchEnumProp(
    name: string,
    get: () => unknown,
    options: { label: string; value: unknown }[]
  ): AcDbEntityRuntimeProperty {
    return {
      name,
      type: 'enum',
      editable: false,
      options,
      accessor: { get }
    }
  }

  /**
   * Maps a stored Tianzheng point into WCS.
   *
   * MOVE / ROTATE / SCALE accumulate on {@link AcDbProxyEntity}'s world
   * transform instead of rewriting the semantic fields.
   */
  protected tchToWcs(point: { x: number; y: number; z?: number }): AcGePoint3d {
    const wcs = new AcGePoint3d(point.x, point.y, point.z ?? 0)
    if (!this._worldTransform.equals(IDENTITY_MATRIX)) {
      wcs.applyMatrix4(this._worldTransform)
    }
    return wcs
  }

  /** WCS X/Y/Z inspector rows for a point field. */
  protected tchPointProps(
    names: readonly [string, string, string],
    get: () => { x: number; y: number; z?: number }
  ): AcDbEntityRuntimeProperty[] {
    return [
      this.tchProp(names[0], 'float', () => this.tchToWcs(get()).x),
      this.tchProp(names[1], 'float', () => this.tchToWcs(get()).y),
      this.tchProp(names[2], 'float', () => this.tchToWcs(get()).z)
    ]
  }

  /** Enum options for a Tianzheng kind, keeping unknown drawing values visible. */
  protected tchKindOptions(kind: string): { label: string; value: unknown }[] {
    if (TCH_KIND_OPTIONS.some(option => option.value === kind)) {
      return TCH_KIND_OPTIONS
    }
    return [...TCH_KIND_OPTIONS, { label: kind, value: kind }]
  }

  /**
   * Closed flag, vertex count, and start/end of a bulge-capable loop list.
   * Start/end rows appear only when the first loop has vertices.
   */
  protected tchLoopProps(
    getLoops: () => readonly AcDbTchPolylineLoopLike[]
  ): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchProp('closed', 'boolean', () => getLoops()[0]?.closed === true),
      this.tchProp('vertexCount', 'int', () =>
        getLoops().reduce((sum, loop) => sum + loop.vertices.length, 0)
      )
    ]
    const asPoint = (
      vertex: AcDbTchBulgeVertexLike | undefined
    ): AcGePoint3dLike =>
      vertex
        ? { x: vertex.x, y: vertex.y, z: vertex.z ?? 0 }
        : { x: 0, y: 0, z: 0 }
    const start = () => getLoops()[0]?.vertices[0]
    const end = () => {
      const loops = getLoops()
      const loop = loops[loops.length - 1]
      const vertices = loop?.vertices
      return vertices?.[vertices.length - 1]
    }
    if (start()) {
      props.push(
        ...this.tchPointProps(['startX', 'startY', 'startZ'], () =>
          asPoint(start())
        ),
        ...this.tchPointProps(['endX', 'endY', 'endZ'], () =>
          asPoint(end() ?? start())
        )
      )
    }
    return props
  }

  override get properties(): AcDbEntityProperties {
    const baseProps: AcDbEntityRuntimeProperty[] = [
      this.tchEnumProp(
        'tchKind',
        () => this._tchKind,
        this.tchKindOptions(this._tchKind)
      ),
      {
        name: 'objectScale',
        type: 'float',
        editable: false,
        accessor: { get: () => this._objectScale }
      }
    ]
    if (this._tchGenerationTag !== undefined) {
      baseProps.push({
        name: 'tchGenerationTag',
        type: 'int',
        editable: false,
        accessor: { get: () => this._tchGenerationTag ?? 0 }
      })
    }
    baseProps.push(...this.getTianzhengProperties())

    if (this._rawProperties) {
      const used = new Set(baseProps.map(prop => prop.name))
      for (const [key, val] of Object.entries(this._rawProperties)) {
        if (used.has(key)) continue
        const propType: AcDbEntityPropertyType =
          typeof val === 'boolean'
            ? 'boolean'
            : typeof val === 'number'
              ? Number.isInteger(val)
                ? 'int'
                : 'float'
              : 'string'
        // Datamap keys come from the drawing (often Chinese labels).
        baseProps.push({
          name: key,
          type: propType,
          editable: false,
          skipTranslation: true,
          accessor: { get: () => val }
        })
      }
    }

    const tianzhengGroup: AcDbEntityPropertyGroup = {
      groupName: 'tianzheng',
      properties: baseProps
    }

    // Decoded TCH objects are custom entities, not proxies. AutoCAD/Tianzheng
    // palettes show General + object properties; they do not list proxy
    // metadata (original DXF name, class IDs, drawing format, …).
    return {
      type: this.type,
      groups: [this.getGeneralProperties(), tianzhengGroup]
    }
  }
}
