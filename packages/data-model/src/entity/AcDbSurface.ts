import type { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbModelerGeometry } from './AcDb3dSolid.js'

/**
 * Represents an ACIS/ASM SURFACE entity.
 *
 * Supported binary faces render in shaded styles; other geometry uses the
 * shared modeler wireframe fallback. DXF export is not yet supported.
 */
export class AcDbSurface extends AcDbModelerGeometry {
  /** The entity type name. */
  static override typeName: string = 'Surface'

  override get dxfTypeName() {
    return 'SURFACE'
  }

  override dxfOutFields(_filer: AcDbDxfFiler): never {
    throw new Error(
      'Cannot write SURFACE to DXF; surface data is not supported'
    )
  }
}
