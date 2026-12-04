import { AcDbModelerGeometry } from './AcDb3dSolid.js'

/**
 * Represents an ACIS/ASM REGION entity.
 *
 * Supported binary SAB faces render as triangles in shaded styles. Other
 * geometry uses the same best-effort wireframe fallback as 3D solids.
 */
export class AcDbRegion extends AcDbModelerGeometry {
  /** The entity type name. */
  static override typeName: string = 'Region'

  override get dxfTypeName() {
    return 'REGION'
  }
}
