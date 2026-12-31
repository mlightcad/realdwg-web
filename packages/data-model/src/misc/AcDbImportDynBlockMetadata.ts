import { AcDbObject, AcDbObjectId } from '../base/AcDbObject.js'
import { AcDbDatabase } from '../database/AcDbDatabase.js'
import { AcDbBlockRepresentationData } from '../object/AcDbBlockRepresentationData.js'
import { AcDbDictionary } from '../object/AcDbDictionary.js'
import {
  ACDB_DYN_BLOCK_ENHANCED_BLOCK,
  ACDB_DYN_BLOCK_REP_DATA,
  ACDB_DYN_BLOCK_REPRESENTATION_DICT
} from './AcDbDynBlockConstants.js'

/**
 * Normalized dictionary descriptor shared by DWG converters when importing
 * extension-dictionary graphs used by dynamic blocks.
 */
export interface AcDbDynBlockDictionarySource {
  handle: string
  ownerHandle?: string
  entries: Array<{ name: string; handle: string }>
}

/**
 * Normalized representation-data descriptor (original dynamic definition handle).
 */
export interface AcDbDynBlockRepresentationSource {
  handle: string
  ownerHandle?: string
  /** Object id / handle of the dynamic block table record. */
  blockHandle: string
}

export interface AcDbImportDynBlockMetadataOptions {
  dictionaries?: Iterable<AcDbDynBlockDictionarySource>
  representationData?: Iterable<AcDbDynBlockRepresentationSource>
}

function normalizeHandle(handle: string | undefined | null): string {
  return String(handle ?? '')
    .trim()
    .toUpperCase()
}

/**
 * Imports dynamic-block dictionary / representation objects into `db`.
 *
 * Both `@mlightcad/libredwg-converter` and `@mlightcad/dwg-converter` should
 * call this after entities and block table records exist, and after setting
 * `extensionDictionary` handles on INSERTs / BTRs.
 *
 * Dictionary keys of interest:
 * - {@link ACDB_DYN_BLOCK_REPRESENTATION_DICT}
 * - {@link ACDB_DYN_BLOCK_REP_DATA}
 * - {@link ACDB_DYN_BLOCK_ENHANCED_BLOCK}
 */
export function acdbImportDynBlockMetadata(
  db: AcDbDatabase,
  options: AcDbImportDynBlockMetadataOptions
): void {
  const repSources = [...(options.representationData ?? [])]
  for (const src of repSources) {
    const handle = normalizeHandle(src.handle)
    const blockHandle = normalizeHandle(src.blockHandle)
    if (!handle || !blockHandle) continue

    let rep = db.getObjectById(handle)
    if (!(rep instanceof AcDbBlockRepresentationData)) {
      rep = new AcDbBlockRepresentationData()
      rep.objectId = handle
      if (src.ownerHandle) {
        rep.ownerId = normalizeHandle(src.ownerHandle)
      }
      rep.database = db
      db.commitObjectHandle(rep)
    }
    ;(rep as AcDbBlockRepresentationData).blockId = blockHandle
  }

  const dictSources = [...(options.dictionaries ?? [])]
  // Root NOD children (ACAD_LAYOUT, ACAD_GROUP, …) are already populated by the
  // DWG/DXF converter. Re-importing their dictionary entry names can add
  // duplicate keys for the same object when LibreDWG decodes those names with a
  // different code page than the object's own name (e.g. layoutName).
  const rootDictionaries = new Set(db.getRootDictionaries())
  // A new database numbers its root dictionaries itself, so any dictionary of
  // the drawing can have the same handle by chance. Only the named object
  // dictionary and its children stand for root dictionaries; another one, such
  // as the extension dictionary of an INSERT, must not be skipped.
  const namedDictionaryOwners = new Set(['', '0'])
  for (const src of dictSources) {
    const ownerHandle = normalizeHandle(src.ownerHandle)
    if (!ownerHandle || ownerHandle === '0') {
      namedDictionaryOwners.add(normalizeHandle(src.handle))
    }
    // A root dictionary that has to move must not get a handle used below.
    db.updateMaxHandle(normalizeHandle(src.handle))
  }
  // Create empty dictionaries first so setAt can reference children that are
  // also dictionaries.
  const dictByHandle = new Map<string, AcDbDictionary>()
  for (const src of dictSources) {
    const handle = normalizeHandle(src.handle)
    if (!handle) continue

    let dict = db.getObjectById(handle)
    const isRoot = dict instanceof AcDbDictionary && rootDictionaries.has(dict)
    if (isRoot && namedDictionaryOwners.has(normalizeHandle(src.ownerHandle))) {
      continue
    }
    if (isRoot || !(dict instanceof AcDbDictionary)) {
      dict = new AcDbDictionary(db)
      dict.objectId = handle
      if (src.ownerHandle) {
        dict.ownerId = normalizeHandle(src.ownerHandle)
      }
      // Moves a root dictionary with the same handle to a new one.
      db.commitObjectHandle(dict)
    }
    dictByHandle.set(handle, dict as AcDbDictionary)
  }

  for (const src of dictSources) {
    const handle = normalizeHandle(src.handle)
    const dict = dictByHandle.get(handle)
    if (!dict || rootDictionaries.has(dict)) continue

    for (const entry of src.entries) {
      const name = entry.name
      const targetHandle = normalizeHandle(entry.handle)
      if (!name || !targetHandle) continue

      // Already stored under another key — do not create a second alias.
      // Check entries() rather than hasId(): ownerId may be pre-assigned from
      // the DWG before setAt wires the dictionary slot.
      let alreadyStored = false
      for (const [, obj] of dict.entries()) {
        if (normalizeHandle(obj.objectId) === targetHandle) {
          alreadyStored = true
          break
        }
      }
      if (alreadyStored) continue

      let target = db.getObjectById(targetHandle)
      if (!target) {
        // Placeholder so has()/getAt succeed for keys like ACAD_ENHANCEDBLOCK
        // when the evaluation-graph object was not fully converted.
        if (
          name === ACDB_DYN_BLOCK_ENHANCED_BLOCK ||
          name === ACDB_DYN_BLOCK_REPRESENTATION_DICT ||
          name === ACDB_DYN_BLOCK_REP_DATA
        ) {
          const placeholder = new AcDbObject()
          placeholder.objectId = targetHandle
          placeholder.database = db
          db.commitObjectHandle(placeholder)
          target = placeholder
        } else {
          continue
        }
      }

      // Avoid re-entry recording issues: setAt expects a typed object; store
      // whatever we resolved (dictionary, representation data, or placeholder).
      dict.setAt(name, target as AcDbObject)
    }
  }
}

/**
 * Resolves a soft/hard dictionary handle field from converter JSON into a
 * normalized object id, or `undefined` when absent.
 */
export function acdbNormalizeExtensionDictionaryId(
  value: unknown
): AcDbObjectId | undefined {
  if (value == null || value === false || value === true) return undefined
  const handle = normalizeHandle(String(value))
  if (!handle || handle === '0') return undefined
  return handle
}
