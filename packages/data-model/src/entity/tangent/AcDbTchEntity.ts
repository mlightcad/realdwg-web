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

  override get properties(): AcDbEntityProperties {
    const baseProps: AcDbEntityRuntimeProperty[] = [
      {
        name: 'tchKind',
        type: 'string',
        editable: false,
        accessor: { get: () => this._tchKind }
      },
      {
        name: 'objectScale',
        type: 'float',
        editable: false,
        accessor: { get: () => this._objectScale }
      },
      ...this.getTianzhengProperties()
    ]

    if (this._rawProperties) {
      for (const [key, val] of Object.entries(this._rawProperties)) {
        const propType: AcDbEntityPropertyType =
          typeof val === 'boolean'
            ? 'boolean'
            : typeof val === 'number'
              ? Number.isInteger(val)
                ? 'int'
                : 'float'
              : 'string'
        baseProps.push({
          name: key,
          type: propType,
          editable: false,
          accessor: { get: () => val }
        })
      }
    }

    const tianzhengGroup: AcDbEntityPropertyGroup = {
      groupName: 'tianzheng',
      properties: baseProps
    }

    const parentGroups = this.getProxyProperties().groups
    return {
      type: this.type,
      groups: [parentGroups[0]!, tianzhengGroup, ...parentGroups.slice(1)]
    }
  }
}
