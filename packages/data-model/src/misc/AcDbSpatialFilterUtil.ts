import {
  AcGeMatrix3d,
  AcGePoint2d,
  type AcGePoint2dLike
} from '@mlightcad/geometry-engine'
import type { AcGiContext } from '@mlightcad/graphic-interface'

import type { AcDbObject } from '../base/AcDbObject.js'
import type { AcDbDatabase } from '../database/AcDbDatabase.js'
import type { AcDbBlockReference } from '../entity/AcDbBlockReference.js'
import { AcDbDictionary } from '../object/AcDbDictionary.js'
import { AcDbDictionaryVar } from '../object/AcDbDictionaryVar.js'
import {
  ACAD_FILTER_DICT,
  ACAD_SPATIAL_FILTER_KEY,
  AcDbSpatialFilter
} from '../object/AcDbSpatialFilter.js'

/**
 * User-data key written onto the drawn INSERT group so the renderer can apply
 * XCLIP clipping planes and optionally draw the clip frame.
 */
export const ACDB_SPATIAL_CLIP_USERDATA = 'spatialClip'

/**
 * Clip payload attached to a drawn block-reference graphic.
 *
 * {@link points} are in the INSERT's block-definition / pre-transform local
 * space (same as entity geometry before `applyMatrix`). The renderer maps them
 * through the drawable's `matrixWorld` when building clipping planes.
 *
 * On the group drawn for a MINSERT they are in the space of its owner, because
 * the insertion transform is on each copy and not on the group.
 */
export interface AcDbSpatialClipUserData {
  /** Polygon in block-local space (rectangle expanded to 4 corners). */
  points: Array<{ x: number; y: number; z: number }>
  /** When true, the clip frame is drawn. Follows XCLIPFRAME. */
  displayBoundary: boolean
  /**
   * When true, keep geometry *outside* the boundary (XCLIP Invert clip).
   * Stored on {@link AcDbSpatialFilter.clipInverted}; not a DXF group yet.
   */
  inverted?: boolean
}

/**
 * Options for creating or replacing an INSERT's spatial filter (XCLIP New).
 */
export interface AcDbSetSpatialFilterOptions {
  /**
   * Clip-boundary vertices in clip OCS. Two points = rectangle (opposite
   * corners); three or more = polygon.
   */
  vertices: readonly AcGePoint2dLike[]
  /**
   * XCLIP ON/OFF (DXF group 71). Default `true`.
   * When false the boundary is kept but clipping is not applied.
   */
  enabled?: boolean
  /**
   * XCLIP Invert clip — keep outside the boundary. Default `false`.
   */
  inverted?: boolean
  /** Front clip plane distance, or `null`/`undefined` to clear. */
  frontClipDistance?: number | null
  /** Back clip plane distance, or `null`/`undefined` to clear. */
  backClipDistance?: number | null
}

/**
 * Resolves the {@link AcDbSpatialFilter} attached to a block reference via
 * `extensionDictionary → ACAD_FILTER → SPATIAL`.
 */
export function acdbGetBlockReferenceSpatialFilter(
  blockRef: AcDbObject
): AcDbSpatialFilter | undefined {
  const db = blockRef.database
  if (!db) return undefined

  const extId = blockRef.extensionDictionary
  if (!extId) return undefined

  const extDict = db.getObjectById(extId)
  if (!(extDict instanceof AcDbDictionary)) return undefined

  const filterDict = extDict.getAt(ACAD_FILTER_DICT)
  if (!(filterDict instanceof AcDbDictionary)) return undefined

  const filter = filterDict.getAt(ACAD_SPATIAL_FILTER_KEY)
  return filter instanceof AcDbSpatialFilter ? filter : undefined
}

/**
 * XCLIPFRAME of a drawing: `0` - clip frames are hidden, `1` - displayed and
 * plotted, `2` - displayed but not plotted. Without a valid value it is `2`,
 * the initial value in AutoCAD.
 *
 * R2010 and later store it in the header, group 280. The older header variable,
 * group 290, is a flag and cannot hold `2`: AutoCAD writes `0` instead and keeps
 * the real value in `AcDbVariableDictionary`. R2000 has only the dictionary.
 */
export function acdbGetXclipFrame(db: AcDbDatabase): 0 | 1 | 2 {
  const header = db.dxfHeaderExtras.find(v => v.name === '$XCLIPFRAME')
    ?.pairs[0]
  const variables = db.objects.dictionary.getAt('AcDbVariableDictionary')
  const variable =
    variables instanceof AcDbDictionary
      ? variables.getAt('XCLIPFRAME')
      : undefined
  const stored =
    variable instanceof AcDbDictionaryVar ? variable.value : undefined

  const raw =
    Number(header?.code) === 280 ? header?.value : (stored ?? header?.value)
  const value = typeof raw === 'boolean' ? Number(raw) : parseInt(String(raw))
  return value === 0 || value === 1 ? value : 2
}

/**
 * Whether clip frames are drawn for `db` in `context`.
 *
 * Screen draws follow XCLIPFRAME `1` and `2`. A plot follows only `1`.
 */
export function acdbAreXclipFramesDisplayed(
  db: AcDbDatabase,
  context?: Pick<AcGiContext, 'isPlotGeneration'>
): boolean {
  const frame = acdbGetXclipFrame(db)
  return context?.isPlotGeneration ? frame === 1 : frame !== 0
}

/**
 * Builds {@link AcDbSpatialClipUserData} for a block reference, or
 * `undefined` when no spatial filter is present, clipping is OFF (group 71),
 * or the boundary has fewer than two points.
 *
 * @param context - Context of the renderer that draws the block reference. It
 *   tells a plot from the screen, see {@link acdbGetXclipFrame}.
 */
export function acdbBuildSpatialClipUserData(
  blockRef: AcDbBlockReference,
  context?: AcGiContext
): AcDbSpatialClipUserData | undefined {
  const filter = acdbGetBlockReferenceSpatialFilter(blockRef)
  // Group 71 doubles as XCLIP ON/OFF: when disabled the boundary is retained
  // but clipping (and the frame) are not applied — matching ObjectARX
  // `getDefinition(..., enabled)`.
  if (
    !filter ||
    !filter.clipBoundaryDisplayEnabled ||
    filter.boundaryVertices.length < 2
  ) {
    return undefined
  }

  const points = filter.getBoundaryPointsInBlockSpace()
  if (points.length < 3) return undefined

  return {
    points: points.map(p => ({ x: p.x, y: p.y, z: p.z })),
    displayBoundary: acdbAreXclipFramesDisplayed(blockRef.database, context),
    inverted: filter.clipInverted || undefined
  }
}

/**
 * Creates or replaces the spatial filter on a block reference (XCLIP New).
 *
 * Boundary points are stored in clip OCS. With an identity clip-space
 * transform, callers should pass WCS XY (or OCS of the current UCS when it
 * matches WCS). {@link AcDbSpatialFilter.originalInverseBlockXform} is set to
 * the inverse of the INSERT's current {@link AcDbBlockReference.blockTransform}
 * so the clip travels with the block content.
 *
 * @returns The filter object, or `undefined` when the INSERT has no database.
 */
export function acdbSetBlockReferenceSpatialFilter(
  blockRef: AcDbBlockReference,
  options: AcDbSetSpatialFilterOptions
): AcDbSpatialFilter | undefined {
  const db = blockRef.database
  if (!db) return undefined
  if (options.vertices.length < 2) return undefined

  const filter = ensureSpatialFilter(blockRef)
  if (!filter) return undefined

  filter.boundaryVertices = options.vertices.map(
    v => new AcGePoint2d(v.x, v.y)
  )
  filter.clipBoundaryNormal.set(0, 0, 1)
  filter.clipBoundaryOrigin.set(0, 0, 0)
  filter.clipBoundaryDisplayEnabled = options.enabled ?? true
  filter.clipInverted = options.inverted ?? false
  filter.clipSpaceTransform = new AcGeMatrix3d().identity()
  // Match AutoCAD's original inverse block xform: full INSERT transform
  // (extrusion · OCS blockTransform). Clip userdata points are mapped back
  // through the drawable matrixWorld, which includes the same extrusion.
  const extrusion = new AcGeMatrix3d().setFromExtrusionDirection(
    blockRef.normal
  )
  const fullInsert = new AcGeMatrix3d().multiplyMatrices(
    extrusion,
    blockRef.blockTransform
  )
  filter.originalInverseBlockXform = fullInsert.invert()

  if (options.frontClipDistance == null) {
    filter.frontClippingEnabled = false
    filter.frontClippingDistance = 0
  } else {
    filter.frontClippingEnabled = true
    filter.frontClippingDistance = options.frontClipDistance
  }

  if (options.backClipDistance == null) {
    filter.backClippingEnabled = false
    filter.backClippingDistance = 0
  } else {
    filter.backClippingEnabled = true
    filter.backClippingDistance = options.backClipDistance
  }

  return filter
}

/**
 * Turns clipping ON or OFF for an existing spatial filter (XCLIP ON / OFF).
 * The boundary is preserved. Returns `false` when no filter exists.
 */
export function acdbSetBlockReferenceSpatialFilterEnabled(
  blockRef: AcDbBlockReference,
  enabled: boolean
): boolean {
  const filter = acdbGetBlockReferenceSpatialFilter(blockRef)
  if (!filter) return false
  filter.clipBoundaryDisplayEnabled = enabled
  return true
}

/**
 * Removes the spatial filter from a block reference (XCLIP Delete).
 * Returns `true` when a filter was removed.
 */
export function acdbRemoveBlockReferenceSpatialFilter(
  blockRef: AcDbBlockReference
): boolean {
  const db = blockRef.database
  if (!db) return false

  const extId = blockRef.extensionDictionary
  if (!extId) return false

  const extDict = db.getObjectById(extId)
  if (!(extDict instanceof AcDbDictionary)) return false

  const filterDict = extDict.getAt(ACAD_FILTER_DICT)
  if (!(filterDict instanceof AcDbDictionary)) return false

  const existing = filterDict.getAt(ACAD_SPATIAL_FILTER_KEY)
  if (!(existing instanceof AcDbSpatialFilter)) return false

  filterDict.remove(ACAD_SPATIAL_FILTER_KEY)
  // Index dict is keyed by objectId; use remove(key) not removeId — getIdAt
  // requires ownerId === index dict, but the real owner is the ACAD_FILTER
  // nested dictionary (set last in ensureSpatialFilter).
  db.objects.spatialFilter.remove(existing.objectId)

  // Drop empty ACAD_FILTER dict entry when nothing else remains.
  if (filterDict.numEntries === 0) {
    extDict.remove(ACAD_FILTER_DICT)
  }

  return true
}

/**
 * Ensures `extensionDictionary → ACAD_FILTER → SPATIAL` exists and returns
 * the {@link AcDbSpatialFilter} (creating one when missing).
 */
function ensureSpatialFilter(
  blockRef: AcDbBlockReference
): AcDbSpatialFilter | undefined {
  const db = blockRef.database
  if (!db) return undefined

  const extId = blockRef.createExtensionDictionary()
  if (!extId) return undefined

  const extDict = db.getObjectById(extId)
  if (!(extDict instanceof AcDbDictionary)) return undefined

  let filterDict = extDict.getAt(ACAD_FILTER_DICT)
  if (!(filterDict instanceof AcDbDictionary)) {
    filterDict = new AcDbDictionary(db)
    extDict.setAt(ACAD_FILTER_DICT, filterDict)
  }

  const existing = filterDict.getAt(ACAD_SPATIAL_FILTER_KEY)
  if (existing instanceof AcDbSpatialFilter) {
    return existing
  }

  const filter = new AcDbSpatialFilter()
  // Index first, then nest under ACAD_FILTER → SPATIAL so the final ownerId
  // (DXF group 330) is the filter dictionary, not the database index dict.
  db.objects.spatialFilter.setAt(filter.objectId, filter)
  filterDict.setAt(ACAD_SPATIAL_FILTER_KEY, filter)
  return filter
}
