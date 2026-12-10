import type { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbModelerGeometry } from './AcDb3dSolid.js'

/**
 * Represents an ACIS/ASM SURFACE entity.
 *
 * Supported binary faces render in shaded styles; other geometry uses the
 * shared modeler wireframe fallback. DXF export is not yet supported because
 * surface-specific subclass data must not be written as a 3DSOLID.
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
    this._uIsolineDensity = value
  }

  /**
   * Number of V isolines (DXF group 72), when present.
   */
  get vIsolineDensity(): number | undefined {
    return this._vIsolineDensity
  }

  set vIsolineDensity(value: number | undefined) {
    this._vIsolineDensity = value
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
