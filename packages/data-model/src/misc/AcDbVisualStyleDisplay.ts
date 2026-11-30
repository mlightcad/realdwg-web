import {
  type AcGiRenderer,
  AcGiRenderMode,
  AcGiVisualStyleType
} from '@mlightcad/graphic-interface'

import { AcDbVisualStyle } from '../object/AcDbVisualStyle.js'

type ActiveVportLike = {
  visualStyleObjectId?: string
  renderMode?: number
  gsView?: {
    visualStyleObjectId?: string
    renderMode?: number
  }
}

type DatabaseLike = {
  tables?: {
    viewportTable?: {
      getActiveVport?: () => ActiveVportLike | undefined
    }
  }
  getObjectById?: (id: string) => unknown
  openObjectForRead?: (id: string) => unknown
}

/**
 * Whether the current draw should use the 2dWireframe (edge-only) path for
 * meshes and similar shaded primitives.
 *
 * Resolution order:
 * 1. Explicit {@link AcGiContext.is2dWireframe} on the renderer context
 * 2. Active VPORT visual style (`AcDbVisualStyle` type / description)
 * 3. Legacy VPORT `renderMode` (pre–AutoCAD 2007 SHADEMODE / DXF 281)
 * 4. Default `true` (classic 2D / `OPTIMIZED_2D`)
 */
export function acdbIs2dWireframeDisplay(
  rendererOrDatabase?:
    | Pick<AcGiRenderer, 'context'>
    | { context?: { database?: unknown; is2dWireframe?: boolean } }
    | unknown
): boolean {
  const context = extractContext(rendererOrDatabase)
  if (typeof context?.is2dWireframe === 'boolean') {
    return context.is2dWireframe
  }

  const database = extractDatabase(rendererOrDatabase, context)
  const vport = database?.tables?.viewportTable?.getActiveVport?.()
  if (!vport) return true

  const vsId =
    vport.visualStyleObjectId ?? vport.gsView?.visualStyleObjectId ?? ''
  if (vsId) {
    const style = openVisualStyle(database, vsId)
    if (style) {
      // Wireframe3D is not 2dWireframe, but SubDMesh still draws edges for it
      // via {@link acdbPreferMeshWireframe}. Keep this helper name-accurate.
      return style.is2dWireframe()
    }
  }

  const mode = vport.renderMode ?? vport.gsView?.renderMode
  if (mode == null) return true
  return mode === AcGiRenderMode.OPTIMIZED_2D
}

/**
 * Whether meshes should draw as face outlines instead of filled triangles.
 *
 * Includes 2dWireframe, 3d Wireframe, and legacy SHADEMODE wireframe modes.
 */
export function acdbPreferMeshWireframe(
  rendererOrDatabase?:
    | Pick<AcGiRenderer, 'context'>
    | { context?: { database?: unknown; is2dWireframe?: boolean } }
    | unknown
): boolean {
  const context = extractContext(rendererOrDatabase)
  if (typeof context?.is2dWireframe === 'boolean') {
    return context.is2dWireframe
  }

  const database = extractDatabase(rendererOrDatabase, context)
  const vport = database?.tables?.viewportTable?.getActiveVport?.()
  if (!vport) return true

  const vsId =
    vport.visualStyleObjectId ?? vport.gsView?.visualStyleObjectId ?? ''
  if (vsId) {
    const style = openVisualStyle(database, vsId)
    if (style) return style.isWireframe()
  }

  const mode = vport.renderMode ?? vport.gsView?.renderMode
  if (mode == null) return true
  return (
    mode === AcGiRenderMode.OPTIMIZED_2D || mode === AcGiRenderMode.WIREFRAME
  )
}

function extractContext(
  rendererOrDatabase: unknown
): { database?: unknown; is2dWireframe?: boolean } | undefined {
  if (rendererOrDatabase == null || typeof rendererOrDatabase !== 'object') {
    return undefined
  }
  const maybe = rendererOrDatabase as {
    context?: { database?: unknown; is2dWireframe?: boolean }
  }
  if (maybe.context && typeof maybe.context === 'object') {
    return maybe.context
  }
  return undefined
}

function extractDatabase(
  rendererOrDatabase: unknown,
  context?: { database?: unknown }
): DatabaseLike | undefined {
  if (context?.database != null && typeof context.database === 'object') {
    return context.database as DatabaseLike
  }
  if (
    rendererOrDatabase != null &&
    typeof rendererOrDatabase === 'object' &&
    'tables' in (rendererOrDatabase as object)
  ) {
    return rendererOrDatabase as DatabaseLike
  }
  return undefined
}

function openVisualStyle(
  database: DatabaseLike | undefined,
  id: string
): AcDbVisualStyle | undefined {
  if (!database || !id) return undefined
  const object =
    database.openObjectForRead?.(id) ?? database.getObjectById?.(id)
  if (object instanceof AcDbVisualStyle) return object
  return undefined
}

/** @internal Exported for tests. */
export function acdbIsWireframeVisualStyleType(
  type: AcGiVisualStyleType
): boolean {
  return (
    type === AcGiVisualStyleType.Wireframe2D ||
    type === AcGiVisualStyleType.Wireframe3D
  )
}
