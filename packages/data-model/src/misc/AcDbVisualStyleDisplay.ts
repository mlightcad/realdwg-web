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

/** How meshes should be drawn for the active visual style. */
export type AcDbMeshDisplayKind = 'wireframe' | 'shaded' | 'shadedWithEdges'

/** Face lighting model used when {@link AcDbMeshDisplay.kind} is shaded. */
export type AcDbMeshLighting = 'none' | 'phong' | 'gooch' | 'gray'

/** Smooth Gouraud normals versus per-face Flat shading. */
export type AcDbMeshFaceQuality = 'smooth' | 'flat'

/**
 * Resolved mesh display for the current draw.
 *
 * Wireframe styles keep {@link lighting} `none`. Shaded styles use AutoCAD
 * default lighting models even when the stored visual style still has the
 * constructor defaults.
 */
export interface AcDbMeshDisplay {
  kind: AcDbMeshDisplayKind
  lighting: AcDbMeshLighting
  faceQuality: AcDbMeshFaceQuality
  /** True for AutoCAD Realistic, which uses stronger specular highlights. */
  specular: boolean
}

const WIREFRAME_DISPLAY: AcDbMeshDisplay = {
  kind: 'wireframe',
  lighting: 'none',
  faceQuality: 'smooth',
  specular: false
}

const DEFAULT_SHADED_DISPLAY: AcDbMeshDisplay = {
  kind: 'shaded',
  lighting: 'phong',
  faceQuality: 'smooth',
  specular: false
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
  return acdbResolveMeshDisplay(rendererOrDatabase).kind === 'wireframe'
}

/**
 * Resolves wireframe vs shaded mesh drawing, lighting model, and face quality.
 *
 * Paper-space {@link AcGiContext.is2dWireframe} still forces the wireframe vs
 * filled branch. When the override is `false`, lighting is still taken from
 * the active visual style when one is present.
 */
export function acdbResolveMeshDisplay(
  rendererOrDatabase?:
    | Pick<AcGiRenderer, 'context'>
    | { context?: { database?: unknown; is2dWireframe?: boolean } }
    | unknown
): AcDbMeshDisplay {
  const context = extractContext(rendererOrDatabase)
  if (context?.is2dWireframe === true) return copyDisplay(WIREFRAME_DISPLAY)

  const database = extractDatabase(rendererOrDatabase, context)
  const vport = database?.tables?.viewportTable?.getActiveVport?.()
  const resolved = vport
    ? resolveVportMeshDisplay(database, vport)
    : context?.is2dWireframe === false
      ? DEFAULT_SHADED_DISPLAY
      : WIREFRAME_DISPLAY

  if (context?.is2dWireframe === false && resolved.kind === 'wireframe') {
    return copyDisplay(DEFAULT_SHADED_DISPLAY)
  }
  return copyDisplay(resolved)
}

function copyDisplay(display: AcDbMeshDisplay): AcDbMeshDisplay {
  return { ...display }
}

function resolveVportMeshDisplay(
  database: DatabaseLike | undefined,
  vport: ActiveVportLike
): AcDbMeshDisplay {
  const vsId =
    vport.visualStyleObjectId ?? vport.gsView?.visualStyleObjectId ?? ''
  if (vsId) {
    const style = openVisualStyle(database, vsId)
    if (style) return meshDisplayFromVisualStyle(style)
  }

  const mode = vport.renderMode ?? vport.gsView?.renderMode
  if (mode == null) return WIREFRAME_DISPLAY
  return meshDisplayFromRenderMode(mode)
}

function meshDisplayFromVisualStyle(style: AcDbVisualStyle): AcDbMeshDisplay {
  if (style.isWireframe()) return WIREFRAME_DISPLAY

  const type = style.type
  const name = normalizeStyleName(style.description)
  const lighting = lightingFromStyle(type, name, style.faceLightingModel)
  const faceQuality = faceQualityFromStyle(
    type,
    name,
    style.faceLightingQuality
  )
  const kind = showsShadedEdges(type, name) ? 'shadedWithEdges' : 'shaded'
  const specular =
    type === AcGiVisualStyleType.Realistic || name === 'realistic'
  return { kind, lighting, faceQuality, specular }
}

function meshDisplayFromRenderMode(mode: number): AcDbMeshDisplay {
  switch (mode) {
    case AcGiRenderMode.OPTIMIZED_2D:
    case AcGiRenderMode.WIREFRAME:
      return WIREFRAME_DISPLAY
    case AcGiRenderMode.FLAT_SHADED:
    case AcGiRenderMode.HIDDEN_LINE:
      return {
        kind: 'shaded',
        lighting: 'phong',
        faceQuality: 'flat',
        specular: false
      }
    case AcGiRenderMode.FLAT_SHADED_WITH_WIREFRAME:
      return {
        kind: 'shadedWithEdges',
        lighting: 'phong',
        faceQuality: 'flat',
        specular: false
      }
    case AcGiRenderMode.GOURAUD_SHADED_WITH_WIREFRAME:
      return {
        kind: 'shadedWithEdges',
        lighting: 'phong',
        faceQuality: 'smooth',
        specular: false
      }
    case AcGiRenderMode.GOURAUD_SHADED:
    default:
      return DEFAULT_SHADED_DISPLAY
  }
}

function lightingFromStyle(
  type: AcGiVisualStyleType,
  name: string,
  faceLightingModel: number
): AcDbMeshLighting {
  if (
    type === AcGiVisualStyleType.Conceptual ||
    name === 'conceptual' ||
    faceLightingModel === 3
  ) {
    return 'gooch'
  }
  if (type === AcGiVisualStyleType.ShadesOfGray || name === 'shadesofgray') {
    return 'gray'
  }
  return 'phong'
}

function faceQualityFromStyle(
  type: AcGiVisualStyleType,
  name: string,
  faceLightingQuality: number
): AcDbMeshFaceQuality {
  if (
    type === AcGiVisualStyleType.Flat ||
    type === AcGiVisualStyleType.FlatWithEdges ||
    name === 'flat' ||
    name === 'flatwithedges'
  ) {
    return 'flat'
  }
  // Named smooth styles keep Gouraud even when the object still has the
  // constructor default quality of 1 (per-face). Modern AutoCAD visual
  // styles often omit DXF 71/72, so that default is common.
  if (isSmoothStyleName(name) || isSmoothStyleType(type)) return 'smooth'
  // 0 = no lighting, 1 = per-face. Only per-vertex (2) is smooth.
  if (faceLightingQuality <= 1) return 'flat'
  return 'smooth'
}

function showsShadedEdges(type: AcGiVisualStyleType, name: string): boolean {
  return (
    type === AcGiVisualStyleType.FlatWithEdges ||
    type === AcGiVisualStyleType.GouraudWithEdges ||
    type === AcGiVisualStyleType.ShadedWithEdges ||
    name === 'shadedwithedges' ||
    name === 'gouraudwithedges' ||
    name === 'flatwithedges'
  )
}

function isSmoothStyleType(type: AcGiVisualStyleType): boolean {
  return (
    type === AcGiVisualStyleType.Gouraud ||
    type === AcGiVisualStyleType.GouraudWithEdges ||
    type === AcGiVisualStyleType.Realistic ||
    type === AcGiVisualStyleType.Conceptual ||
    type === AcGiVisualStyleType.Shaded ||
    type === AcGiVisualStyleType.ShadedWithEdges ||
    type === AcGiVisualStyleType.ShadesOfGray ||
    type === AcGiVisualStyleType.XRay
  )
}

function isSmoothStyleName(name: string): boolean {
  return (
    name === 'gouraud' ||
    name === 'realistic' ||
    name === 'conceptual' ||
    name === 'shaded' ||
    name === 'shadedwithedges' ||
    name === 'shadesofgray' ||
    name === 'xray'
  )
}

function normalizeStyleName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
}

function extractContext(
  rendererOrDatabase: unknown
): { database?: unknown; is2dWireframe?: boolean } | undefined {
  if (rendererOrDatabase == null || typeof rendererOrDatabase !== 'object') {
    return undefined
  }
  const maybe = rendererOrDatabase as {
    context?: { database?: unknown; is2dWireframe?: boolean }
    database?: unknown
    is2dWireframe?: boolean
  }
  if (maybe.context && typeof maybe.context === 'object') {
    return maybe.context
  }
  // Allow passing an AcGiContext (or AcTrRenderContext) directly.
  if ('database' in maybe || 'is2dWireframe' in maybe) {
    return maybe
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
