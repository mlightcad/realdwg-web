import type { AcDbAcisModel } from '../acis/index.js'
import { acdbAcisIsolineSegmentsFromModel } from '../acis/index.js'
import type { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbModelerGeometry } from './AcDb3dSolid.js'

/**
 * Represents an ACIS/ASM SURFACE entity.
 *
 * Supported binary faces render in shaded styles; other geometry uses the
 * shared modeler wireframe fallback plus AutoCAD-style U/V isolines (planar
 * clipped UV lines, or Coons grids on four-sided non-planar faces). Missing
 * densities fall back to AutoCAD's SURFU/SURFV default of 6. DXF export is
 * not yet supported because surface-specific subclass data must not be
 * written as a 3DSOLID.
 */
export class AcDbSurface extends AcDbModelerGeometry {
  /** The entity type name. */
  static override typeName: string = 'Surface'

  /** Number of U isolines (DXF group 71 under AcDbSurface). */
  private _uIsolineDensity?: number
  /** Number of V isolines (DXF group 72 under AcDbSurface). */
  private _vIsolineDensity?: number

  override get dxfTypeName() {
    return 'SURFACE'
  }

  /**
   * Number of U isolines (DXF group 71), when present.
   */
  get uIsolineDensity(): number | undefined {
    return this._uIsolineDensity
  }

  set uIsolineDensity(value: number | undefined) {
    if (this._uIsolineDensity === value) return
    this._uIsolineDensity = value
    this.rebuildModelerGeometryCaches()
  }

  /**
   * Number of V isolines (DXF group 72), when present.
   */
  get vIsolineDensity(): number | undefined {
    return this._vIsolineDensity
  }

  set vIsolineDensity(value: number | undefined) {
    if (this._vIsolineDensity === value) return
    this._vIsolineDensity = value
    this.rebuildModelerGeometryCaches()
  }

  /**
   * Appends U/V isolines to the edge wireframe (AutoCAD surface display).
   *
   * Missing densities fall back to SURFU/SURFV's AutoCAD default of 6.
   * Explicit `0` suppresses that axis only; the other still defaults or
   * mirrors a non-null sibling value.
   */
  protected override augmentWireframeWithModel(
    wireframe: Float32Array,
    model: AcDbAcisModel
  ): Float32Array {
    // When only one density is present (or the other was rejected as
    // out-of-range), mirror it — AutoCAD usually keeps U/V matched.
    // LibreDWG often omits 71/72 on non-planar surface subclasses; AutoCAD
    // still displays SURFU/SURFV (default 6) in that case. Do not mirror
    // through an explicit 0 — that suppresses one axis, not both.
    const defaultIsolines = 6
    const resolve = (
      primary: number | undefined,
      sibling: number | undefined
    ): number => {
      if (primary != null) return primary
      // Mirror a present sibling only when it is a positive density; never
      // treat an explicit 0 as the other axis's fallback.
      if (sibling != null && sibling > 0) return sibling
      return defaultIsolines
    }
    const u = resolve(this._uIsolineDensity, this._vIsolineDensity)
    const v = resolve(this._vIsolineDensity, this._uIsolineDensity)
    if (u <= 0 && v <= 0) {
      return wireframe
    }
    const isolines = acdbAcisIsolineSegmentsFromModel(model, u, v)
    if (isolines.length === 0) {
      return wireframe
    }
    const merged = new Float32Array(wireframe.length + isolines.length)
    merged.set(wireframe, 0)
    merged.set(isolines, wireframe.length)
    return merged
  }

  /**
   * Reads SURFACE-specific DXF groups (71/72) after the AcDbSurface marker.
   *
   * @param code - DXF group code.
   * @param value - Numeric group value.
   * @returns True when the group was consumed.
   */
  protected override applyModelerEntityDxfGroup(
    code: number,
    value: number
  ): boolean {
    if (code === 71) {
      this._uIsolineDensity = value
      return true
    }
    if (code === 72) {
      this._vIsolineDensity = value
      return true
    }
    return false
  }

  override dxfOutFields(_filer: AcDbDxfFiler): never {
    throw new Error(
      'Cannot write SURFACE to DXF; surface data is not supported'
    )
  }
}
