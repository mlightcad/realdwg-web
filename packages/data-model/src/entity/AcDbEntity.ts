import { AcCmColor, AcCmTransparency } from '@mlightcad/common'
import {
  AcGeBox3d,
  acgeIntersectCurves,
  AcGeIntersectPrimitive,
  AcGeMatrix3d,
  AcGePlane,
  AcGePoint3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import {
  AcGiDirectBatchPrimitive,
  AcGiEntity,
  AcGiLineStyle,
  AcGiLineWeight,
  AcGiRenderer,
  AcGiStyleType,
  AcGiSubEntityTraits
} from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type {
  AcDbCloneDependencies,
  AcDbIdMapping
} from '../base/AcDbIdMapping.js'
import { AcDbObject } from '../base/AcDbObject.js'
import type { AcDbTypedValue } from '../base/AcDbTypedValue.js'
import type { AcDbLayerTableRecord } from '../database/AcDbLayerTableRecord.js'
import { ByBlock, ByLayer, DEFAULT_LINE_TYPE } from '../misc/AcDbConstants.js'
import { AcDbIntersect } from '../misc/AcDbIntersect.js'
import { AcDbOsnapMode } from '../misc/AcDbOsnapMode.js'
import { acdbReferenceLayerScope } from '../misc/AcDbReferenceLayer.js'
import {
  AcDbEntityProperties,
  AcDbEntityPropertyGroup
} from './AcDbEntityProperties.js'

/**
 * Abstract base class for all drawing entities.
 *
 * This class provides the fundamental functionality for all drawing entities,
 * including layer management, color handling, linetype support, visibility,
 * and geometric operations. All specific entity types (lines, circles, text, etc.)
 * inherit from this class.
 *
 * @example
 * ```typescript
 * class MyEntity extends AcDbEntity {
 *   get geometricExtents(): AcGeBox3d {
 *     // Implementation for geometric extents
 *   }
 *
 *   draw(renderer: AcGiRenderer): AcGiEntity | undefined {
 *     // Implementation for drawing
 *   }
 * }
 * ```
 */
export abstract class AcDbEntity extends AcDbObject {
  /** The entity type name */
  static typeName: string = 'Entity'
  /** The layer name this entity belongs to */
  private _layer?: string
  /** The color of this entity */
  private _color?: AcCmColor
  /**
   * True when this entity's unresolved color is the ByLayer default (DXF file
   * omitted color group 62/420). Keeps the entity's color lazily unallocated
   * — {@link getEntityColor} materializes it as ByLayer on first access instead
   * of eagerly allocating one `AcCmColor` per entity (~89% of typical drawings).
   */
  private _colorIsByLayerDefault: boolean = false
  /** The linetype name for this entity */
  private _lineType?: string
  /** The line weight for this entity */
  private _lineWeight?: AcGiLineWeight
  /** The linetype scale factor for this entity */
  private _linetypeScale?: number
  /** Whether this entity is visible */
  private _visibility: boolean = true
  /** The transparency level of this entity (0-1), materialized on first access. */
  private _transparency?: AcCmTransparency
  /** Whether transparency was explicitly assigned on this entity. */
  private _transparencySet: boolean = false
  /** DXF group 67 paper-space flag captured during dxfIn. */
  private _dxfPaperSpace: boolean = false
  /**
   * AcDbEntity groups without a native model — 284 shadow mode, 347 material,
   * 380/390 plot style — kept for DXF round trip. Allocated only when present.
   * The 430 color-book name is not kept: it would override a color changed
   * after reading.
   */
  private _dxfCommonExtras?: AcDbTypedValue[]

  /**
   * Gets the type name of this entity.
   *
   * This method returns the entity type by removing the "AcDb" prefix
   * from the constructor name.
   *
   * @returns The entity type name
   *
   * @example
   * ```typescript
   * const entity = new AcDbLine();
   * console.log(entity.type); // "Line"
   * ```
   */
  get type() {
    return (this.constructor as typeof AcDbEntity).typeName
  }

  /**
   * Gets the DXF entity type name written to the file.
   *
   * This value is the literal DXF record type emitted for the entity during
   * DXF export, such as `LINE`, `INSERT`, or `DIMENSION`.
   *
   * Every concrete entity class must explicitly define this property so the
   * DXF export contract stays local to the entity implementation rather than
   * being inferred by the base class.
   *
   * @returns The DXF entity type name used during export
   */
  abstract get dxfTypeName(): string

  /**
   * Gets the name of the layer referenced by this entity.
   *
   * @returns The layer name
   *
   * @example
   * ```typescript
   * const layerName = entity.layer;
   * ```
   */
  get layer() {
    if (this._layer == null) {
      this._layer = this.database.clayer ?? '0'
    }
    return this._layer
  }

  /**
   * Sets the name of the layer for this entity.
   *
   * @param value - The new layer name
   *
   * @example
   * ```typescript
   * entity.layer = 'MyLayer';
   * ```
   */
  set layer(value: string) {
    this._layer = value
  }

  /**
   * Gets the color information of this entity.
   *
   * @returns The color object for this entity
   *
   * @example
   * ```typescript
   * const color = entity.color;
   * ```
   */
  get color() {
    return this.getEntityColor()
  }

  /**
   * Sets the color information for this entity.
   *
   * @param value - The new color object
   *
   * @example
   * ```typescript
   * entity.color = new AcCmColor(0xFF0000);
   * ```
   */
  set color(value: AcCmColor) {
    this.setEntityColor(value)
  }

  /**
   * Resolved color applied on this entity. It will resolve layer colors and block colors as needed.
   */
  get resolvedColor() {
    return this.resolveStandardColor()
  }

  /**
   * Default ByLayer / ByBlock colour resolution for entities without an INSERT owner.
   */
  protected resolveStandardColor() {
    let color = this.color
    if (color.isByLayer) {
      const layerColor = this.getLayerColor()
      if (layerColor && layerColor.RGB != null) {
        color = layerColor
      }
    } else if (color.isByBlock) {
      // AutoCAD / ODA: ByBlock without an INSERT owner displays as ACI 7
      // (foreground / black-white), not CECOLOR. CECOLOR only seeds newly
      // created entities. Nested block ByBlock colours are applied during
      // block rendering; attributes override this method to resolve against
      // their owning INSERT.
      color = new AcCmColor().setForeground()
    }
    return color
  }

  /**
   * Gets the name of the line type referenced by this entity.
   *
   * @returns The linetype name
   *
   * @example
   * ```typescript
   * const lineType = entity.lineType;
   * ```
   */
  get lineType() {
    if (this._lineType == null) {
      this._lineType = this.database?.celtype ?? ByLayer
    }
    return this._lineType
  }

  /**
   * Sets the name of the line type for this entity.
   *
   * @param value - The new linetype name
   *
   * @example
   * ```typescript
   * entity.lineType = 'DASHED';
   * ```
   */
  set lineType(value: string) {
    if (!value) {
      this._lineType = ByLayer
    } else if (value.toUpperCase() === 'BYLAYER') {
      this._lineType = ByLayer
    } else if (value.toUpperCase() === 'BYBLOCK') {
      this._lineType = ByBlock
    } else {
      this._lineType = value
    }
  }

  /**
   * Gets the line weight used by this entity.
   *
   * @returns The line weight value
   */
  get lineWeight() {
    if (this._lineWeight == null) {
      this._lineWeight = this.database.celweight ?? AcGiLineWeight.ByLayer
    }
    return this._lineWeight
  }

  /**
   * Sets the line weight for this entity.
   *
   * @param value - The new line weight value
   */
  set lineWeight(value: AcGiLineWeight) {
    this._lineWeight = value
  }

  /**
   * Layer whose properties ByBlock entities inherit when this entity draws a
   * block and is ByLayer itself.
   *
   * This is the layer of the entity. While an entity on layer 0 is drawn as
   * part of a block, it is the layer of the entity referencing that block.
   */
  get resolvedLayer(): AcDbLayerTableRecord | undefined {
    const referenceLayer =
      this.layer === '0' ? acdbReferenceLayerScope()?.layer : undefined
    return referenceLayer ?? this.database.tables.layerTable.getAt(this.layer)
  }

  /**
   * Color that ByBlock entities inherit when this entity draws a block.
   *
   * Differs from {@link resolvedColor} only for a ByLayer entity on layer 0 of
   * a block, see {@link resolvedLayer}. The entity's own graphics keep the
   * color of layer 0 there: they stay bound to their layer, so renderers
   * recolor them for each reference.
   */
  get resolvedBlockColor(): AcCmColor {
    const layerColor = this.color.isByLayer
      ? this.resolvedLayer?.color
      : undefined
    return layerColor?.RGB != null ? layerColor : this.resolvedColor
  }

  /**
   * Whether this entity has text with an inline ByBlock color (`\C0`). In a
   * block, such text takes the color of the entity referencing the block even
   * if this entity has a color of its own.
   */
  get hasInlineByBlockColor(): boolean {
    return false
  }

  /**
   * Linetype name that ByBlock entities inherit when this entity draws a block.
   *
   * ByLayer resolves to the linetype of {@link resolvedLayer}. ByBlock is
   * returned unchanged, because this entity then has no owner to inherit from.
   */
  get resolvedLineType(): string {
    if (this.lineType !== ByLayer) return this.lineType
    return this.resolvedLayer?.linetype || DEFAULT_LINE_TYPE
  }

  /**
   * Lineweight that ByBlock entities inherit when this entity draws a block.
   *
   * ByLayer resolves to the lineweight of {@link resolvedLayer}. ByBlock is
   * returned unchanged, because this entity then has no owner to inherit from.
   */
  get resolvedLineWeight(): AcGiLineWeight {
    if (this.lineWeight !== AcGiLineWeight.ByLayer) return this.lineWeight
    return this.resolvedLayer?.lineWeight ?? AcGiLineWeight.ByLineWeightDefault
  }

  /**
   * Gets the line type scale factor of this entity.
   *
   * When an entity is first instantiated, its line type scale is initialized
   * to an invalid value. When the entity is added to the database, if a
   * linetype scale has not been specified for the entity, it is set to the
   * database's current line type scale value.
   *
   * @returns The linetype scale factor
   *
   * @example
   * ```typescript
   * const scale = entity.linetypeScale;
   * ```
   */
  get linetypeScale() {
    if (this._linetypeScale == null) {
      this._linetypeScale = this.database.celtscale ?? -1
    }
    return this._linetypeScale
  }

  /**
   * Sets the line type scale factor for this entity.
   *
   * @param value - The new linetype scale factor
   *
   * @example
   * ```typescript
   * entity.linetypeScale = 2.0;
   * ```
   */
  set linetypeScale(value: number) {
    this._linetypeScale = value
  }

  /**
   * Gets whether this entity is visible.
   *
   * @returns True if the entity is visible, false otherwise
   *
   * @example
   * ```typescript
   * const isVisible = entity.visibility;
   * ```
   */
  get visibility() {
    return this._visibility
  }

  /**
   * Sets whether this entity is visible.
   *
   * @param value - True to make the entity visible, false to hide it
   *
   * @example
   * ```typescript
   * entity.visibility = false; // Hide the entity
   * ```
   */
  set visibility(value: boolean) {
    this._visibility = value
  }

  /**
   * Gets the transparency level of this entity.
   *
   * @returns The transparency value.
   *
   * @example
   * ```typescript
   * const transparency = entity.transparency;
   * ```
   */
  get transparency() {
    return (this._transparency ??= new AcCmTransparency())
  }

  /**
   * Sets the transparency level of this entity.
   *
   * @param value - The transparency value.
   *
   * @example
   * ```typescript
   * entity.transparency = 0.5; // 50% transparent
   * ```
   */
  set transparency(value: AcCmTransparency) {
    this._transparency = value.clone()
    this._transparencySet = true
  }

  /**
   * Returns whether a layer value has been explicitly assigned on this entity.
   */
  protected hasExplicitLayer() {
    return this._layer != null
  }

  /**
   * Returns whether a color value has been explicitly assigned on this entity.
   */
  protected hasExplicitColor() {
    return this._color != null || this._colorIsByLayerDefault
  }

  /**
   * Returns the stored entity color, initializing it from CECOLOR if needed.
   *
   * Entities marked by {@link applyDxfFileDefaults} are materialized as the
   * ByLayer default instead of the CECOLOR seed, which is exactly what the
   * eager allocation used to store for them.
   */
  protected getEntityColor() {
    if (this._color == null) {
      if (this._colorIsByLayerDefault) {
        this._color = new AcCmColor().setByLayer()
      } else {
        this._color = new AcCmColor()
        if (this.database.cecolor) {
          this._color.copy(this.database.cecolor)
        }
      }
    }
    return this._color
  }

  /**
   * Assigns the stored entity color.
   */
  protected setEntityColor(value: AcCmColor) {
    this._colorIsByLayerDefault = false
    if (this._color == null) this._color = new AcCmColor()
    this._color.copy(value)
  }

  /**
   * Returns whether unresolved entity color should be initialized from CECOLOR.
   * ByLayer-default entities (from DXF without color group) must NOT be seeded
   * with CECOLOR — they should stay as ByLayer.
   */
  protected shouldResolveColorFromCecolor() {
    return !this._colorIsByLayerDefault
  }

  /**
   * Applies DXF file defaults right after reading this entity from a DXF file.
   *
   * Per DXF spec, an omitted color (62/420) or linetype (6) is ByLayer and an
   * omitted linetype scale (48) is 1. The spec names no default for the
   * lineweight (370), but files leave it out when it is ByLayer. CECOLOR,
   * CELTYPE, CELTSCALE and CELWEIGHT only seed entities created
   * programmatically (see {@link resolveEffectiveProperties}, mirroring
   * `AcDbEntity::setDatabaseDefaults`).
   *
   * Records the color default lazily instead of allocating an `AcCmColor` per
   * entity.
   *
   * @internal
   */
  applyDxfFileDefaults() {
    if (this._color == null) {
      this._colorIsByLayerDefault = true
    }
    this._lineType ??= ByLayer
    this._linetypeScale ??= 1
    this._lineWeight ??= AcGiLineWeight.ByLayer
  }

  /**
   * Returns whether transparency has been explicitly assigned on this entity.
   */
  protected hasExplicitTransparency() {
    return this._transparencySet
  }

  /**
   * Writes common entity-level DXF fields (layer, linetype, color, etc.).
   *
   * Subclasses should call this first, then write their own fields.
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
    // For better downstream compatibility, emit only the entity-level subclass
    // marker here. The object-level marker (AcDbObject) is omitted for entities.
    filer.writeSubclassMarker('AcDbEntity')
    filer.writeString(8, this.layer)
    filer.writeString(6, this.lineType)
    filer.writeDouble(48, this.linetypeScale)
    filer.writeInt16(60, this.visibility ? 0 : 1)
    filer.writeCmColor(this.color)
    filer.writeLineWeight(370, this.lineWeight)
    // AutoCAD omits group 440 when the entity transparency is ByLayer.
    if (!this.transparency.isByLayer) {
      filer.writeTransparency(this.transparency)
    }
    const owner = this.database.tables.blockTable.getIdAt(this.ownerId)
    if (owner?.isPaperSapce) {
      filer.writeInt16(67, 1)
    }
    this.dxfOutCommonExtras(filer)
    return this
  }

  /** Writes the preserved {@link _dxfCommonExtras} the target can carry. */
  private dxfOutCommonExtras(filer: AcDbDxfFiler) {
    const extras = this._dxfCommonExtras
    if (!extras) return
    const caps = filer.capabilities
    for (const item of extras) {
      const code = Number(item.code)
      // 380/390 arrived with R2000; 284/347 with R2007.
      const supported =
        code === 380 || code === 390
          ? caps.supportsLineWeight
          : caps.supportsUtf8CodePage
      if (!supported) continue
      // Handles must point at OBJECTS records that this export writes.
      if (
        (code === 347 || code === 390) &&
        !filer.isObjectIdWritten(String(item.value))
      ) {
        continue
      }
      filer.writeRawPairs([item])
    }
  }

  /**
   * Reads AcDbEntity common fields until the next subclass marker or object end.
   */
  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)

    // Tolerate missing AcDbEntity marker (R12 / some writers omit it).
    const hadEntityMarker = filer.atSubclassData('AcDbEntity')
    if (!hadEntityMarker) {
      const next = filer.peekItem()
      if (next && Number(next.code) === 100) {
        // Different subclass — leave for derived class. The record has no
        // common groups at all, so every one of them takes its default.
        this.applyDxfFileDefaults()
        return this
      }
    }

    // Groups 62/420 must be assigned through the color setter. Mutating
    // `this.color` in place is wrong when a subclass getter returns a clone
    // (AcDbHatch follows HPCOLOR/CECOLOR until color is explicit).
    let color: AcCmColor | undefined

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)

      if (code === 100) {
        // Next subclass (e.g. AcDbLine) — push back for derived dxfInFields.
        filer.pushBackItem(item)
        break
      }

      switch (code) {
        case 8:
          this.layer = String(item.value)
          break
        case 6:
          this.lineType = String(item.value)
          break
        case 48:
          this.linetypeScale = Number(item.value)
          break
        case 60:
          this.visibility = Number(item.value) === 0
          break
        case 62:
          if (color == null) color = new AcCmColor()
          color.colorIndex = Number(item.value)
          break
        case 420:
          if (color == null) color = new AcCmColor()
          color.setRGBValue(Number(item.value))
          break
        case 370:
          this.lineWeight = Number(item.value)
          break
        case 440:
          this.transparency = AcCmTransparency.deserialize(Number(item.value))
          break
        case 67:
          // Paper-space flag — ownership is resolved by the document reader.
          this._dxfPaperSpace = Number(item.value) !== 0
          break
        case 410:
          // Layout tab name — ownership uses group 67 / owner handle.
          break
        case 92:
        case 160:
        case 310:
          // Proxy graphics byte count / binary chunks — skip for now.
          break
        case 284:
        case 347:
        case 380:
        case 390:
          // Shadow mode / material / plot style — kept verbatim.
          ;(this._dxfCommonExtras ??= []).push({
            code: item.code,
            value: item.value
          })
          break
        case 430:
          // Color-book name — see _dxfCommonExtras.
          break
        default:
          if (!hadEntityMarker) {
            // R12 flat layout: entity-specific groups (10/20/1/…) follow common
            // fields with no subclass marker. Hand them to the derived reader.
            filer.pushBackItem(item)
            if (color != null) {
              this.color = color
            }
            this.applyDxfFileDefaults()
            return this
          }
          // With an AcDbEntity marker, stay resilient to unknown common codes
          // (forward compatible) until the next subclass marker.
          break
      }
    }

    if (color != null) {
      this.color = color
    }

    // Omitted groups take the DXF file defaults, not the settings for new
    // entities. The ByLayer color is recorded lazily instead of allocating
    // `new AcCmColor().setByLayer()` per entity (~89% of typical drawings);
    // see {@link applyDxfFileDefaults}.
    this.applyDxfFileDefaults()

    return this
  }

  /**
   * DXF group 67 paper-space flag from the last {@link dxfInFields} pass.
   * Used by the streaming document reader to choose model vs paper ownership.
   * @internal
   */
  get dxfPaperSpace(): boolean {
    return this._dxfPaperSpace
  }

  /**
   * Resolves the effective properties of this entity.
   *
   * This method determines the final, usable values for entity properties such as
   * layer, linetype, lineweight, color, and other display-related attributes.
   * If a property is not explicitly set on the entity (for example, it is undefined
   * or specified as *ByLayer* / *ByBlock*), the value is resolved according to the
   * current AutoCAD system variables and drawing context.
   *
   * Typical system variables involved in the resolution process include, but are
   * not limited to:
   * - `CLAYER`    – Current layer
   * - `CELTYPE`   – Current linetype
   * - `CELWEIGHT` – Current lineweight
   * - `CECOLOR`   – Current color
   *
   * The resolution follows AutoCAD semantics:
   * - Explicitly assigned entity properties take precedence
   * - *ByLayer* properties are inherited from the entity’s layer
   * - *ByBlock* properties are inherited from the owning block reference
   * - If no explicit value can be determined, the corresponding system variable
   *   or default drawing value is used
   *
   * This method does not change user-defined property settings; it only computes
   * and applies the final effective values used for display, selection, and
   * downstream processing.
   */
  resolveEffectiveProperties() {
    if (this._layer == null) {
      this._layer = this.database.clayer ?? '0'
    }

    if (this._color == null && this.shouldResolveColorFromCecolor()) {
      this._color = new AcCmColor()
      if (this.database.cecolor) {
        this._color.copy(this.database.cecolor)
      }
    }

    if (this._lineType == null) {
      this._lineType = this.database.celtype ?? ByLayer
    }

    if (this._linetypeScale == null) {
      this._linetypeScale = this.database.celtscale ?? -1
    }

    if (this._lineWeight == null) {
      this._lineWeight = this.database.celweight ?? AcGiLineWeight.ByLayer
    }
  }

  /**
   * Returns the full property definition for this entity, including
   * all property groups and runtime accessors.
   *
   * This getter is used by the property inspector UI to:
   * - determine the layout and grouping of properties,
   * - look up editable flags and metadata,
   * - read/write live values on this entity using accessors.
   *
   * The returned structure contains:
   * - static metadata (label, type, group structure),
   * - dynamic accessor bindings that expose the actual values stored in the entity.
   *
   * Note: The `groups` array contains `AcDbEntityPropertyGroup` objects whose
   * `properties` entries are runtime-resolved property descriptors that include
   * {@link AcDbPropertyAccessor} objects. Each property object therefore
   * conforms to `AcDbEntityRuntimeProperty`.
   */
  get properties(): AcDbEntityProperties {
    return {
      type: this.type,
      groups: [this.getGeneralProperties()]
    }
  }

  /**
   * Gets the grip points for this entity.
   *
   * Grip points are the control points that can be used to modify the entity.
   * This method should be overridden by subclasses to provide entity-specific
   * grip points.
   *
   * @returns Array of grip points as 3D points
   *
   * @example
   * ```typescript
   * const gripPoints = entity.subGetGripPoints();
   * ```
   */
  subGetGripPoints() {
    const gripPoints = new Array<AcGePoint3d>()
    return gripPoints
  }

  /**
   * Moves the grip points at the specified indices by the given offset.
   *
   * This method should be overridden by subclasses to provide entity-specific
   * grip editing behavior, matching AutoCAD `AcDbEntity::subMoveGripPointsAt`.
   *
   * @param indices - Zero-based indexes into the array returned by {@link subGetGripPoints}
   * @param offset - WCS translation offset applied to the selected grips
   * @returns This entity after the grip edit
   *
   * @example
   * ```typescript
   * entity.subMoveGripPointsAt([0], new AcGeVector3d(1, 0, 0));
   * ```
   */
  subMoveGripPointsAt(
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    indices: number[],
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    offset: AcGeVector3dLike
  ): this {
    return this
  }

  /**
   * Gets the stretch points for this entity.
   *
   * Stretch points are used by the STRETCH command. Points that lie inside
   * the crossing selection are moved by {@link subMoveStretchPointsAt}.
   * Matches AutoCAD `AcDbEntity::subGetStretchPoints`.
   *
   * The default returns the same points as {@link subGetGripPoints}.
   *
   * @returns Array of stretch points as 3D points in WCS
   */
  subGetStretchPoints(): AcGePoint3d[] {
    return this.subGetGripPoints()
  }

  /**
   * Moves the stretch points at the specified indices by the given offset.
   *
   * Matches AutoCAD `AcDbEntity::subMoveStretchPointsAt`. The default
   * translates the whole entity via {@link transformBy}, ignoring which
   * indices were selected. Entities that support local stretch must override
   * this to move only the selected points.
   *
   * @param indices - Zero-based indexes into {@link subGetStretchPoints}
   * @param offset - WCS translation offset
   * @returns This entity after the stretch
   */
  subMoveStretchPointsAt(indices: number[], offset: AcGeVector3dLike): this {
    if (indices.length === 0) return this
    return this.transformBy(AcGeMatrix3d.makeTranslation(offset))
  }

  /**
   * Gets the object snap points for this entity.
   *
   * Object snap points are the points that can be used for precise positioning
   * when drawing or editing. This method should be overridden by subclasses
   * to provide entity-specific snap points.
   *
   * @param osnapMode - The object snap mode
   * @param pickPoint - The pick point
   * @param lastPoint - The last point
   * @param snapPoints - Array to populate with snap points
   * @param gsMark - The object id of subentity. For now, it is used by INSERT
   * entity only. In AutoCAD, it uses AcGiSubEntityTraits::setSelectionMarkerInput
   * to set GS marker of the subentity involved in the object snap operation. For
   * now, we don't provide such a GS marker mechanism yet. So passed id of subentity
   * as GS marker. Maybe this behavior will change in the future.
   * @param insertionMat - Cumulative insertion transform matrix from nested block
   * references. This parameter is primarily used by INSERT entities.
   *
   * @example
   * ```typescript
   * const snapPoints: AcGePoint3d[] = [];
   * entity.subGetOsnapPoints(AcDbOsnapMode.Endpoint, 0, pickPoint, lastPoint, snapPoints);
   * ```
   */
  subGetOsnapPoints(
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    osnapMode: AcDbOsnapMode,
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    pickPoint: AcGePoint3dLike,
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    lastPoint: AcGePoint3dLike,
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    snapPoints: AcGePoint3dLike[],
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    gsMark?: AcDbObjectId,
    // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
    insertionMat?: AcGeMatrix3d
  ) {}

  /**
   * Finds intersection points between this entity and another entity.
   *
   * This method mirrors ObjectARX `AcDbEntity::intersectWith`. Intersection
   * points are returned in WCS. The optional `projPlane` argument corresponds
   * to the ObjectARX overload that intersects the projections of both
   * entities onto a plane (apparent intersection). `gsMarker` subentity
   * filtering is not implemented.
   *
   * Subclasses should override {@link subGetIntersectCurves} instead of this
   * method.
   *
   * @param entity - The other entity
   * @param intType - Whether to extend this entity, the other entity, both, or neither
   * @param projPlane - Optional projection plane for apparent intersection
   * @returns Intersection points in WCS; empty when the entities do not intersect
   */
  intersectWith(
    entity: AcDbEntity,
    intType: AcDbIntersect = AcDbIntersect.OnBothOperands,
    projPlane?: AcGePlane
  ): AcGePoint3d[] {
    const a = this.subGetIntersectCurves()
    const b = entity.subGetIntersectCurves()
    if (a.length === 0 || b.length === 0) return []
    const extendA =
      intType === AcDbIntersect.ExtendThis ||
      intType === AcDbIntersect.ExtendBoth
    const extendB =
      intType === AcDbIntersect.ExtendArg ||
      intType === AcDbIntersect.ExtendBoth
    return acgeIntersectCurves(a, b, extendA, extendB, projPlane)
  }

  /**
   * Returns the WCS curve primitives used by {@link intersectWith}.
   *
   * Default implementation returns `[]` (no intersections). Subclasses with
   * drawable curve geometry override this; callers should use `intersectWith`.
   * Entities without curve primitives (text, points, attributes) keep this
   * empty default, matching ObjectARX.
   */
  subGetIntersectCurves(): AcGeIntersectPrimitive[] {
    return []
  }

  /**
   * Transforms this entity by the specified matrix.
   *
   * This method applies a geometric transformation to the entity.
   * Subclasses should override this method to provide entity-specific
   * transformation behavior.
   *
   * @param matrix - The transformation matrix to apply
   * @returns This entity after transformation
   *
   * @example
   * ```typescript
   * const matrix = AcGeMatrix3d.translation(10, 0, 0);
   * entity.transformBy(matrix);
   * ```
   */
  // @ts-expect-error not use '_' prefix so that typedoc can the correct parameter to generate doc
  transformBy(matrix: AcGeMatrix3d): this {
    return this
  }

  /**
   * Returns a new entity that is a clone of this entity transformed by
   * `matrix`, mirroring ObjectARX `AcDbEntity::getTransformedCopy()`.
   *
   * The default implementation clones this entity and calls
   * {@link transformBy} on the clone. Subclasses that need database-context
   * during the transform (for example TEXT/`MIRRTEXT`) may override this.
   *
   * @param matrix - Transformation matrix to apply to the copy.
   * @returns A non-database-resident transformed copy.
   */
  getTransformedCopy(matrix: AcGeMatrix3d): AcDbEntity {
    const copy = this.clone()
    copy.transformBy(matrix)
    return copy
  }

  /**
   * Breaks this entity into a set of simpler entities, mirroring ObjectARX
   * `AcDbEntity::explode()`.
   *
   * The returned entities are new, non-database-resident objects expressed in
   * WCS. This entity is not modified: as in ObjectARX, it is up to the caller
   * (for example the EXPLODE command) to append the returned entities to a
   * block table record and to erase the original entity.
   *
   * An empty array means the entity cannot be exploded (ObjectARX returns
   * `Acad::eNotApplicable` in that case), e.g. lines, arcs, circles, single
   * line text, MINSERT block references or blocks whose definition disallows
   * exploding.
   *
   * This method is non-virtual: subclasses customize the behavior by
   * overriding {@link subExplode}.
   *
   * @returns The entities this entity breaks into, or an empty array when it
   *          cannot be exploded.
   *
   * @example
   * ```typescript
   * const parts = polyline.explode()
   * if (parts.length > 0) {
   *   db.tables.blockTable.modelSpace.appendEntity(parts)
   *   polyline.erase()
   * }
   * ```
   */
  explode(): AcDbEntity[] {
    return this.subExplode() ?? []
  }

  /**
   * Explodes this entity. Called by {@link explode}; mirrors ObjectARX
   * `AcDbEntity::subExplode()`.
   *
   * Overrides must return new, non-database-resident entities in WCS and must
   * not modify this entity. The default implementation returns `undefined`,
   * meaning the entity cannot be exploded.
   *
   * @returns The exploded entities, or `undefined` / an empty array when this
   *          entity cannot be exploded.
   */
  protected subExplode(): AcDbEntity[] | undefined {
    return undefined
  }

  /**
   * Joins `other` into a new entity with this as the primary, mirroring
   * ObjectARX `AcDbEntity::joinEntity()`.
   *
   * The returned entity is a new, non-database-resident object. This entity and
   * `other` are not modified: the caller (for example the JOIN command) must
   * append the result and erase the sources.
   *
   * Returns `undefined` when the two entities cannot be joined (ObjectARX
   * `Acad::eNotApplicable`), e.g. closed curves, non-collinear lines, or
   * unsupported types.
   *
   * This method is non-virtual: subclasses customize behavior by overriding
   * {@link subJoinEntity}.
   *
   * @param other - Secondary entity to join with this primary.
   * @returns The joined entity, or `undefined` when join is not applicable.
   */
  joinEntity(other: AcDbEntity): AcDbEntity | undefined {
    return this.subJoinEntity(other)
  }

  /**
   * Joins `others` into a new entity with this as the primary, mirroring
   * ObjectARX `AcDbEntity::joinEntities()`.
   *
   * Same contract as {@link joinEntity}: returns a new entity and does not
   * mutate or erase inputs. Subclasses that support batch rules (gapped
   * collinear lines, concentric arcs, polyline chains) override
   * {@link subJoinEntities}.
   *
   * @param others - Secondary entities to join with this primary.
   * @returns The joined entity, or `undefined` when join is not applicable.
   */
  joinEntities(others: readonly AcDbEntity[]): AcDbEntity | undefined {
    return this.subJoinEntities(others)
  }

  /**
   * Pairwise join hook for {@link joinEntity}. Default: not joinable.
   */
  protected subJoinEntity(_other: AcDbEntity): AcDbEntity | undefined {
    return undefined
  }

  /**
   * Multi-entity join hook for {@link joinEntities}.
   *
   * Default folds a single secondary through {@link joinEntity}; longer lists
   * return `undefined` unless a subclass overrides for batch join rules.
   */
  protected subJoinEntities(
    others: readonly AcDbEntity[]
  ): AcDbEntity | undefined {
    if (others.length === 0) return undefined
    if (others.length === 1) return this.joinEntity(others[0])
    return undefined
  }

  /**
   * Copies the general entity properties of `source` to this entity, mirroring
   * ObjectARX `AcDbEntity::setPropertiesFrom()`.
   *
   * The copied properties are layer, color, linetype, linetype scale,
   * lineweight, transparency and visibility. Unset (lazily resolved) values
   * stay unset so that database defaults still apply when this entity is
   * appended to a database.
   *
   * @param source - Entity whose properties are copied.
   * @returns This entity.
   */
  setPropertiesFrom(source: AcDbEntity): this {
    this._layer = source._layer
    this._color = source._color?.clone()
    this._colorIsByLayerDefault = source._colorIsByLayerDefault
    this._lineType = source._lineType
    this._linetypeScale = source._linetypeScale
    this._lineWeight = source._lineWeight
    this._visibility = source._visibility
    this._transparency = source._transparency?.clone()
    this._transparencySet = source._transparencySet
    return this
  }

  /**
   * Adds the layer and linetype this entity references.
   *
   * @param deps - Dependency collector.
   */
  override collectCloneDependencies(deps: AcDbCloneDependencies): void {
    super.collectCloneDependencies(deps)
    deps.addName('layer', this.layer)
    const lineType = this.lineType
    if (lineType !== ByLayer && lineType !== ByBlock) {
      deps.addName('linetype', lineType)
    }
  }

  /**
   * Translates the layer and linetype names of a cloned entity.
   *
   * @param idMap - Id mapping of the current clone operation.
   */
  override translateClonedReferences(idMap: AcDbIdMapping): void {
    super.translateClonedReferences(idMap)
    if (this._layer != null) {
      this._layer = idMap.translateName('layer', this._layer)
    }
    if (
      this._lineType != null &&
      this._lineType !== ByLayer &&
      this._lineType !== ByBlock
    ) {
      this._lineType = idMap.translateName('linetype', this._lineType)
    }
  }

  /**
   * Gets the geometric extents of this entity.
   *
   * This method should be implemented by subclasses to return the
   * bounding box that encompasses the entire entity.
   *
   * @returns The geometric extents as a 3D bounding box
   *
   * @example
   * ```typescript
   * const extents = entity.geometricExtents;
   * console.log(`Min: ${extents.minPoint}, Max: ${extents.maxPoint}`);
   * ```
   */
  abstract get geometricExtents(): AcGeBox3d

  /**
   * Erase the current entity from the associated database.
   *
   * @returns — true if an entity in the database existed and has been removed,
   * or false if the entity does not exist.
   */
  erase() {
    return this.database.tables.blockTable.removeEntity(this.objectId)
  }

  /**
   * Draws this entity using the specified renderer.
   *
   * This method should be implemented by subclasses to provide
   * entity-specific drawing behavior.
   *
   * @param renderer - The renderer to use for drawing
   * @param delay - The flag to delay creating one rendered entity and just create one dummy
   * entity. Renderer can delay heavy calculation operation to avoid blocking UI when this flag
   * is true. For now, text and mtext entity supports this flag only. Other types of entities
   * just ignore this flag.
   * @returns The rendered entity, or undefined if drawing failed
   */
  abstract subWorldDraw(
    renderer: AcGiRenderer,
    delay?: boolean
  ): AcGiEntity | undefined

  /**
   * The batchable primitive kind emitted by {@link subWorldDraw}, when this entity
   * is eligible for direct geometry batching without an intermediate drawable tree.
   *
   * Default `null`: not eligible. Simple entities override to return the expected
   * primitive kind (`lineStrip`, `point`, `area`, …). Renderers should still treat
   * capture misses (wide polyline → `area` instead of `lines`, multi-draw, etc.)
   * as a fallback to the legacy path.
   *
   * @internal
   */
  get directBatchPrimitive(): AcGiDirectBatchPrimitive | null {
    return null
  }

  /**
   * Called by cad application when it wants the entity to draw itself in WCS (World Coordinate
   * System) and acts as a wrapper / dispatcher around subWorldDraw(). The children class should
   * never overidde this method.
   *
   * It executes the following logic:
   * - Skips drawing when the entity's layer is not drawable under the database
   *   {@link AcDbDatabase.drawNoPlotLayers} policy
   * - Handles traits (color, linetype, lineweight, transparency, etc.)
   * - Sets {@link AcGiRenderer.context} database for draw-time database lookups
   * - Calls subWorldDraw() to do the actual geometry output
   *
   * @param renderer - The renderer to use for drawing
   * @param delay - The flag to delay creating one rendered entity and just create one dummy
   * entity. Renderer can delay heavy calculation operation to avoid blocking UI when this flag
   * is true. For now, text and mtext entity supports this flag only. Other types of entities
   * just ignore this flag.
   * @returns The rendered entity, or undefined if drawing failed
   */
  worldDraw(renderer: AcGiRenderer, delay?: boolean): AcGiEntity | undefined {
    if (!this.database.isLayerDrawable(this.layer)) {
      return undefined
    }

    this.applyEntityTraits(renderer.subEntityTraits)
    renderer.context.database = this.database
    const drawable = this.subWorldDraw(renderer, delay)
    this.attachEntityInfo(drawable)
    return drawable
  }

  /**
   * Sets `traits` to the properties of this entity.
   *
   * {@link worldDraw} does this before {@link subWorldDraw}. An entity that
   * draws other entities first has to repeat it for graphics of its own,
   * because each of them leaves its properties on the shared traits.
   *
   * @param traits - Renderer traits to update.
   */
  protected applyEntityTraits(traits: AcGiSubEntityTraits) {
    // Keep `color` resolved (the layer swatch is what actually gets drawn), but
    // record whether it was authored ByLayer. The two are indistinguishable
    // afterwards — ByLayer on an ACI-7 layer also resolves to an absolute ACI 7
    // — and INSERT layer-0 inheritance depends on telling them apart.
    traits.isColorByLayer = this.color.isByLayer
    traits.color = this.resolvedColor
    traits.lineType = this.lineStyle
    traits.lineTypeScale = this.linetypeScale
    traits.lineWeight = this.lineWeight
    traits.transparency = this.transparency
    traits.layer = this.layer
    traits.drawOrder = 0
    // Reset per-entity; wipeouts and MTEXT masks set these in subWorldDraw.
    traits.isBackgroundFill = false
    traits.isTextMask = false
    if ('thickness' in this) {
      traits.thickness = this.thickness as number
    }
  }

  /**
   * Paints `traits` with a color taken from a style (DIMCLRD, MLEADER style
   * colors) instead of this entity's own color.
   *
   * {@link worldDraw} records on the traits whether the entity color was
   * ByLayer. A substituted color carries its own provenance: leaving the
   * entity's flag in place makes renderers treat an explicit style color as
   * layer-bound and repaint it with the layer color.
   *
   * @param traits - Renderer traits to update.
   * @param color - Color to draw with.
   * @param isByLayer - Whether `color` follows the layer. Defaults to
   *   `color.isByLayer`; pass `true` for a layer color already resolved to a
   *   concrete value.
   * @returns A callback restoring the previous color and provenance.
   */
  protected applyTraitsColor(
    traits: AcGiSubEntityTraits,
    color: AcCmColor,
    isByLayer: boolean = color.isByLayer
  ): () => void {
    const previousColor = traits.color
    const previousIsColorByLayer = traits.isColorByLayer
    traits.color = color
    traits.isColorByLayer = isByLayer
    return () => {
      traits.color = previousColor
      traits.isColorByLayer = previousIsColorByLayer
    }
  }

  /**
   * Creates the "General" property group for this entity.
   *
   * This group contains common metadata attributes shared by all CAD entities
   * (e.g., handle, layer). Each property includes a runtime {@link AcDbPropertyAccessor}
   * allowing the property inspector to read and update live values.
   *
   * Subclasses may override this method to append additional general-purpose
   * properties while still preserving this base set.
   *
   * @returns A fully resolved property group containing runtime-accessible properties.
   */
  protected getGeneralProperties(): AcDbEntityPropertyGroup {
    return {
      groupName: 'general',

      properties: [
        {
          name: 'handle',
          type: 'string',
          editable: false,
          accessor: {
            get: (): string => this.objectId
          }
        },
        {
          name: 'color',
          type: 'color',
          editable: true,
          accessor: {
            get: (): AcCmColor => this.color,
            set: (newVal: AcCmColor): void => {
              this.color = newVal
            }
          }
        },
        {
          name: 'layer',
          type: 'layer',
          editable: true,
          accessor: {
            get: (): string => this.layer,
            set: (newVal: string): void => {
              this.layer = newVal
            }
          }
        },
        {
          name: 'linetype',
          type: 'linetype',
          editable: true,
          accessor: {
            get: (): string => this.lineType,
            set: (newVal: string): void => {
              this.lineType = newVal
            }
          }
        },
        {
          name: 'linetypeScale',
          type: 'float',
          editable: true,
          accessor: {
            get: (): number => this.linetypeScale,
            set: (newVal: number): void => {
              this.linetypeScale = newVal
            }
          }
        },
        {
          name: 'lineWeight',
          type: 'lineweight',
          editable: true,
          accessor: {
            get: (): AcGiLineWeight => this.lineWeight,
            set: (newVal: AcGiLineWeight): void => {
              this.lineWeight = newVal
            }
          }
        },
        {
          name: 'transparency',
          type: 'transparency',
          editable: true,
          accessor: {
            get: (): AcCmTransparency => this.transparency,
            set: (newVal: AcCmTransparency): void => {
              this.transparency = newVal
            }
          }
        }
      ]
    }
  }

  /**
   * Gets the line style for this entity.
   *
   * This method returns the line style based on the entity's linetype
   * and other properties.
   *
   * @returns The line style object
   *
   * @example
   * ```typescript
   * const lineStyle = entity.lineStyle;
   * ```
   */
  get lineStyle(): AcGiLineStyle {
    return this.resolveLineStyle(this.lineType)
  }

  /**
   * Resolves a linetype name to the line style this entity draws it with.
   *
   * @param lineType - Linetype name, `ByLayer` or `ByBlock`
   */
  protected resolveLineStyle(lineType: string): AcGiLineStyle {
    const { type, name } = this.getLineType(lineType)
    const lineTypeRecord = this.database?.tables.linetypeTable.getAt(name)
    if (lineTypeRecord) {
      return { type, ...lineTypeRecord.linetype }
    } else {
      return {
        type,
        name,
        standardFlag: 0,
        description: '',
        totalPatternLength: 0
      }
    }
  }

  /**
   * Resolves a linetype name, handling ByLayer and ByBlock references as
   * needed.
   *
   * @param lineType - Linetype name, `ByLayer` or `ByBlock`
   * @returns The resolved line type
   *
   * @example
   * ```typescript
   * const lineType = entity.getLineType(entity.lineType);
   * ```
   */
  private getLineType(lineType: string): {
    type: AcGiStyleType
    name: string
  } {
    if (lineType == ByLayer) {
      const layer = this.database.tables.layerTable.getAt(this.layer)
      if (layer && layer.linetype) {
        return {
          type: 'ByLayer',
          name: layer.linetype
        }
      }
    } else if (lineType == ByBlock) {
      // ByBlock without a referencing entity displays as Continuous. Inside a
      // block, AcDbRenderingCache.draw substitutes the referencing entity's
      // linetype before this runs.
      return {
        type: 'ByBlock',
        name: DEFAULT_LINE_TYPE
      }
    } else {
      return {
        type: 'UserSpecified',
        name: lineType
      }
    }
    return {
      type: 'UserSpecified',
      name: DEFAULT_LINE_TYPE
    }
  }

  /**
   * Gets the color of the layer this entity belongs to.
   *
   * This method retrieves the color from the layer table for the
   * layer this entity belongs to.
   *
   * @returns The layer color, or undefined if the layer doesn't exist
   *
   * @example
   * ```typescript
   * const layerColor = entity.getLayerColor();
   * ```
   */
  protected getLayerColor() {
    const layer = this.database.tables.layerTable.getAt(this.layer)
    if (layer == null) {
      console.error(
        `The layer with name '${this.layer}' not found in drawing database!`
      )
    } else {
      return layer.color
    }
    return null
  }

  /**
   * Attaches entity information to a graphic interface entity.
   *
   * This method transfers essential entity properties (object ID, owner ID,
   * layer name, and visibility) from this entity to the target graphic
   * interface entity. This is typically used during the rendering process
   * to ensure the graphic entity has the correct metadata.
   *
   * @param target - The graphic interface entity to attach information to
   *
   */
  private attachEntityInfo(target: AcGiEntity | null | undefined) {
    if (target) {
      target.objectId = this.objectId
      if (this.attrs.has('ownerId')) {
        target.ownerId = this.ownerId
      }
      target.layerName = this.layer
      target.visible = this.visibility
    }
  }
}
