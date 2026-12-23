import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import { AcDbObject, type AcDbObjectId } from '../base/AcDbObject.js'
import type { AcDbBlockTableRecord } from '../database/AcDbBlockTableRecord.js'
import type { AcDbEntity } from '../entity/AcDbEntity.js'

/**
 * Single `(entityId -> sortHandle)` entry in an {@link AcDbSortentsTable}.
 */
export interface AcDbSortentsEntry {
  /** Soft-pointer ID of the entity in the owning block record (DXF 331). */
  entityId: AcDbObjectId
  /** Hex handle determining the entity's draw-order position (DXF 5). */
  sortHandle: AcDbObjectId
}

const BIGINT_ZERO = BigInt(0)
const BIGINT_ONE = BigInt(1)

function normalizeHandle(id: AcDbObjectId | undefined | null): string {
  return String(id ?? '')
    .trim()
    .toUpperCase()
}

function parseHexHandle(handle: string): bigint | undefined {
  if (!handle || !/^[0-9A-F]+$/i.test(handle)) {
    return undefined
  }
  return BigInt(`0x${handle}`)
}

/**
 * Nongraphical `SORTENTSTABLE` object storing per-block entity draw order.
 *
 * Owned by an {@link AcDbBlockTableRecord}'s extension dictionary under key
 * `'ACAD_SORTENTS'`. Each entry maps an entity's `objectId` (DXF group 331) to
 * an effective sort handle (DXF group 5). Entities in the block are drawn in
 * ascending numeric order of their effective sort handle (falling back to the
 * entity's own handle when unmapped).
 */
export class AcDbSortentsTable extends AcDbObject {
  private _blockId: AcDbObjectId = ''
  private _entries: AcDbSortentsEntry[] = []
  private _sortByEntityId = new Map<string, string>()
  /**
   * Last `_entries` index per normalized entity ID. Large drawings hold
   * 100k+ entries per block, so upserts must not scan the array. DXF input may
   * repeat an entity ID; the last entry wins, matching `_sortByEntityId`.
   */
  private _indexByEntityId = new Map<string, number>()

  /**
   * Soft-pointer ID of the owning {@link AcDbBlockTableRecord} (DXF group 330).
   */
  get blockId(): AcDbObjectId {
    return this._blockId
  }
  set blockId(value: AcDbObjectId) {
    this._blockId = normalizeHandle(value)
  }

  /**
   * Number of explicit `(entityId, sortHandle)` entries in this table.
   */
  get numEntries(): number {
    return this._entries.length
  }

  /**
   * Read-only view of `(entityId, sortHandle)` entries in table order.
   */
  get entries(): readonly AcDbSortentsEntry[] {
    return this._entries
  }

  /**
   * Entity IDs stored in this table (DXF group 331), in table order.
   */
  get entityIds(): readonly AcDbObjectId[] {
    return this._entries.map(entry => entry.entityId)
  }
  set entityIds(value: readonly AcDbObjectId[]) {
    this._entries = value.map(id => ({ entityId: id, sortHandle: '' }))
    this.rebuildMap()
  }

  /**
   * Appends a legacy entity-only entry when no explicit sort handle is supplied.
   */
  addEntityId(id: AcDbObjectId, sortHandle: AcDbObjectId = ''): void {
    if (sortHandle) {
      this.setSortHandle(id, sortHandle)
      return
    }
    const entityId = normalizeHandle(id)
    if (!entityId || entityId === '0') return
    this._entries.push({ entityId, sortHandle: '' })
    this.rebuildMap()
  }

  /**
   * Replaces all `(entityId, sortHandle)` entries in this table.
   */
  setEntries(entries: Iterable<AcDbSortentsEntry>): void {
    this._entries = []
    this._sortByEntityId.clear()
    this._indexByEntityId.clear()
    for (const entry of entries) {
      const entityKey = normalizeHandle(entry.entityId)
      if (!entityKey || entityKey === '0') continue
      const sortKey = normalizeHandle(entry.sortHandle)
      this.upsertInternal(entityKey, sortKey)
    }
  }

  /**
   * Explicit sort handle mapped for `entityId`, or `undefined` when the entity
   * uses its own handle as its draw-order key.
   */
  getSortHandle(entityId: AcDbObjectId): AcDbObjectId | undefined {
    const key = normalizeHandle(entityId)
    if (!key) return undefined
    const mapped = this._sortByEntityId.get(key)
    return mapped || undefined
  }

  /**
   * Effective sort handle for `entityId`: its mapped sort handle when present,
   * otherwise its own normalized handle.
   */
  getEffectiveSortHandle(entityId: AcDbObjectId): string {
    const key = normalizeHandle(entityId)
    if (!key) return ''
    return this._sortByEntityId.get(key) || key
  }

  /**
   * Assigns or updates the explicit `sortHandle` for `entityId`.
   */
  setSortHandle(entityId: AcDbObjectId, sortHandle: AcDbObjectId): void {
    const entityKey = normalizeHandle(entityId)
    const sortKey = normalizeHandle(sortHandle)
    if (entityKey && sortKey) {
      this.upsertInternal(entityKey, sortKey)
      this.tryGetDatabase()?.updateMaxHandle(sortKey)
    }
  }

  /**
   * Removes any explicit sort-handle mapping for `entityId`.
   */
  removeEntity(entityId: AcDbObjectId): boolean {
    const key = normalizeHandle(entityId)
    if (!key) return false
    const next = this._entries.filter(
      entry => normalizeHandle(entry.entityId) !== key
    )
    if (next.length === this._entries.length) {
      return false
    }
    this._entries = next
    this.rebuildMap()
    return true
  }

  /**
   * Clears all entries from this table.
   */
  clear(): void {
    this._entries = []
    this._sortByEntityId.clear()
    this._indexByEntityId.clear()
  }

  /**
   * Returns `entities` (or the owning block's entities) sorted in ascending
   * effective draw order (back-to-front).
   */
  getFullDrawOrder<T extends { objectId: AcDbObjectId }>(
    entities?: readonly T[]
  ): T[] {
    const source =
      entities ?? (this.resolveBlockEntities() as unknown as readonly T[])
    if (source.length <= 1 || this._entries.length === 0) {
      return [...source]
    }
    return this.orderItemsById(source, item => item.objectId)
  }

  /**
   * Orders arbitrary items (for example raw converter entity descriptors) by
   * the effective draw order of their handle.
   */
  orderItemsByHandle<T>(
    items: readonly T[],
    getHandle: (item: T) => string | undefined
  ): T[] {
    if (items.length <= 1 || this._entries.length === 0) {
      return [...items]
    }
    return this.orderItemsById(items, item => getHandle(item) ?? '')
  }

  /**
   * Moves `entityIds` to the bottom of the draw order (drawn first / behind all
   * other entities in the block).
   */
  moveToBottom(entityIds: readonly AcDbObjectId[]): void {
    const current = this.currentOrderedIds()
    if (current.length <= 1) return
    const movingSet = this.collectTargetSet(entityIds, current)
    if (movingSet.size === 0) return

    const moving = current.filter(id => movingSet.has(id))
    const rest = current.filter(id => !movingSet.has(id))
    this.applyDesiredOrder([...moving, ...rest], current, movingSet)
  }

  /**
   * Moves `entityIds` to the top of the draw order (drawn last / in front of
   * all other entities in the block).
   */
  moveToTop(entityIds: readonly AcDbObjectId[]): void {
    const current = this.currentOrderedIds()
    if (current.length <= 1) return
    const movingSet = this.collectTargetSet(entityIds, current)
    if (movingSet.size === 0) return

    const rest = current.filter(id => !movingSet.has(id))
    const moving = current.filter(id => movingSet.has(id))
    this.applyDesiredOrder([...rest, ...moving], current, movingSet)
  }

  /**
   * Moves `entityIds` immediately behind `targetIds` in draw order. When
   * multiple target IDs are given (for example outer + island hatch boundaries),
   * places `entityIds` behind the earliest target so every boundary stays above.
   */
  moveBelow(
    entityIds: readonly AcDbObjectId[],
    targetIds: AcDbObjectId | readonly AcDbObjectId[]
  ): void {
    const current = this.currentOrderedIds()
    if (current.length <= 1) return
    const movingSet = this.collectTargetSet(entityIds, current)
    if (movingSet.size === 0) return
    const targets = this.collectTargetSet(
      typeof targetIds === 'string' ? [targetIds] : targetIds,
      current
    )
    for (const id of movingSet) targets.delete(id)
    if (targets.size === 0) return

    const moving = current.filter(id => movingSet.has(id))
    const rest = current.filter(id => !movingSet.has(id))
    const insertIndex = rest.findIndex(id => targets.has(id))
    if (insertIndex < 0) return

    const desired = [
      ...rest.slice(0, insertIndex),
      ...moving,
      ...rest.slice(insertIndex)
    ]
    this.applyDesiredOrder(desired, current, movingSet)
  }

  /**
   * Moves `entityIds` immediately in front of `targetIds` in draw order. When
   * multiple target IDs are given, places `entityIds` after the latest target.
   */
  moveAbove(
    entityIds: readonly AcDbObjectId[],
    targetIds: AcDbObjectId | readonly AcDbObjectId[]
  ): void {
    const current = this.currentOrderedIds()
    if (current.length <= 1) return
    const movingSet = this.collectTargetSet(entityIds, current)
    if (movingSet.size === 0) return
    const targets = this.collectTargetSet(
      typeof targetIds === 'string' ? [targetIds] : targetIds,
      current
    )
    for (const id of movingSet) targets.delete(id)
    if (targets.size === 0) return

    const moving = current.filter(id => movingSet.has(id))
    const rest = current.filter(id => !movingSet.has(id))
    let lastTargetIndex = -1
    for (let i = 0; i < rest.length; i++) {
      if (targets.has(rest[i])) lastTargetIndex = i
    }
    if (lastTargetIndex < 0) return

    const desired = [
      ...rest.slice(0, lastTargetIndex + 1),
      ...moving,
      ...rest.slice(lastTargetIndex + 1)
    ]
    this.applyDesiredOrder(desired, current, movingSet)
  }

  /**
   * Swaps the draw-order positions of two entities.
   */
  swapOrder(firstId: AcDbObjectId, secondId: AcDbObjectId): void {
    const a = normalizeHandle(firstId)
    const b = normalizeHandle(secondId)
    if (!a || !b || a === b) return
    const handleA = this.getEffectiveSortHandle(a)
    const handleB = this.getEffectiveSortHandle(b)
    this.setSortHandle(a, handleB)
    this.setSortHandle(b, handleA)
  }

  override dxfOutFields(filer: AcDbDxfFiler) {
    super.dxfOutFields(filer)
    filer.writeSubclassMarker('AcDbSortentsTable')
    if (this._blockId) {
      filer.writeObjectId(330, this._blockId)
    }
    for (const entry of this._entries) {
      filer.writeObjectId(331, entry.entityId)
      if (entry.sortHandle) {
        filer.writeHandle(5, entry.sortHandle)
      }
    }
    return this
  }

  override dxfInFields(filer: AcDbDxfFiler): this {
    super.dxfInFields(filer)
    filer.atSubclassData('AcDbSortentsTable')
    this._blockId = ''
    this._entries = []
    this._sortByEntityId.clear()

    let pendingEntry: AcDbSortentsEntry | undefined
    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      if (code === 100) {
        filer.pushBackItem(item)
        break
      }
      switch (code) {
        case 330:
          this._blockId = normalizeHandle(String(item.value))
          break
        case 331: {
          const entityId = normalizeHandle(String(item.value))
          if (!entityId || entityId === '0') {
            pendingEntry = undefined
            break
          }
          pendingEntry = {
            entityId,
            sortHandle: ''
          }
          this._entries.push(pendingEntry)
          break
        }
        case 5: {
          const sortHandle = normalizeHandle(String(item.value))
          if (pendingEntry && !pendingEntry.sortHandle && sortHandle) {
            pendingEntry.sortHandle = sortHandle
            this.tryGetDatabase()?.updateMaxHandle(sortHandle)
          }
          pendingEntry = undefined
          break
        }
        default:
          break
      }
    }
    this.rebuildMap()
    return this
  }

  private upsertInternal(entityId: string, sortHandle: string): void {
    const existingIdx = this._indexByEntityId.get(entityId)
    if (existingIdx !== undefined) {
      this._entries[existingIdx] = { entityId, sortHandle }
    } else {
      this._indexByEntityId.set(entityId, this._entries.length)
      this._entries.push({ entityId, sortHandle })
    }
    if (sortHandle) {
      this._sortByEntityId.set(entityId, sortHandle)
    } else {
      this._sortByEntityId.delete(entityId)
    }
  }

  private rebuildMap(): void {
    this._sortByEntityId.clear()
    this._indexByEntityId.clear()
    for (let i = 0; i < this._entries.length; i++) {
      const entry = this._entries[i]
      const entityKey = normalizeHandle(entry.entityId)
      const sortKey = normalizeHandle(entry.sortHandle)
      if (entityKey) {
        this._indexByEntityId.set(entityKey, i)
      }
      if (entityKey && sortKey) {
        this._sortByEntityId.set(entityKey, sortKey)
      }
    }
  }

  private isLegacyEntityListOnly(): boolean {
    return (
      this._entries.length > 0 &&
      this._sortByEntityId.size === 0 &&
      this._entries.every(entry => !entry.sortHandle)
    )
  }

  private orderItemsById<T>(
    items: readonly T[],
    getId: (item: T) => string
  ): T[] {
    if (this.isLegacyEntityListOnly()) {
      const rankById = new Map<string, number>()
      this._entries.forEach((entry, idx) => {
        const key = normalizeHandle(entry.entityId)
        if (key && !rankById.has(key)) rankById.set(key, idx)
      })
      return items
        .map((item, index) => ({
          item,
          index,
          rank: rankById.get(normalizeHandle(getId(item))) ?? Infinity
        }))
        .sort((a, b) =>
          a.rank !== b.rank ? a.rank - b.rank : a.index - b.index
        )
        .map(wrapped => wrapped.item)
    }

    const decorated = items.map((item, index) => {
      const id = normalizeHandle(getId(item))
      const effective = id ? this._sortByEntityId.get(id) || id : ''
      return {
        item,
        index,
        key: parseHexHandle(effective)
      }
    })

    decorated.sort((a, b) => {
      if (a.key !== undefined && b.key !== undefined) {
        if (a.key < b.key) return -1
        if (a.key > b.key) return 1
        return a.index - b.index
      }
      if (a.key !== undefined) return -1
      if (b.key !== undefined) return 1
      return a.index - b.index
    })

    return decorated.map(entry => entry.item)
  }

  private resolveBlockEntities(): AcDbEntity[] {
    const db = this.tryGetDatabase()
    if (!db || !this._blockId) return []
    const direct = db.tables.blockTable.getIdAt(this._blockId) as
      | AcDbBlockTableRecord
      | undefined
    if (direct) return direct.newIterator().toArray()
    for (const btr of db.tables.blockTable.newIterator()) {
      if (normalizeHandle(btr.objectId) === this._blockId) {
        return btr.newIterator().toArray()
      }
    }
    return []
  }

  private tryGetDatabase() {
    try {
      return this.database
    } catch {
      return undefined
    }
  }

  private currentOrderedIds(): string[] {
    const blockEntities = this.resolveBlockEntities()
    if (blockEntities.length > 0) {
      return this.getFullDrawOrder(blockEntities).map(e =>
        normalizeHandle(e.objectId)
      )
    }
    return this._entries.map(e => normalizeHandle(e.entityId)).filter(Boolean)
  }

  private collectTargetSet(
    ids: readonly AcDbObjectId[],
    universe: readonly string[]
  ): Set<string> {
    const present = new Set(universe)
    const out = new Set<string>()
    for (const raw of ids) {
      const norm = normalizeHandle(raw)
      if (norm && present.has(norm)) {
        out.add(norm)
      }
    }
    return out
  }

  private applyDesiredOrder(
    desired: readonly string[],
    current: readonly string[],
    movedSet: ReadonlySet<string>
  ): void {
    const n = desired.length
    if (n <= 1) return

    let firstDiff = -1
    for (let i = 0; i < n; i++) {
      if (desired[i] !== current[i]) {
        firstDiff = i
        break
      }
    }
    if (firstDiff < 0) return

    const existingKeys = new Map<string, bigint>()
    let prevMonotonic = BIGINT_ZERO
    for (let i = 0; i < current.length; i++) {
      const id = current[i]
      const parsed = parseHexHandle(this.getEffectiveSortHandle(id))
      const key =
        parsed !== undefined && parsed > prevMonotonic
          ? parsed
          : prevMonotonic + BIGINT_ONE
      existingKeys.set(id, key)
      prevMonotonic = key
    }

    // Suffix minimum of existing keys of unmoved entities strictly after `i`.
    const unmovedUpperBound = new Array<bigint | undefined>(n)
    let minUnmoved: bigint | undefined
    for (let i = n - 1; i >= 0; i--) {
      unmovedUpperBound[i] = minUnmoved
      const id = desired[i]
      if (!movedSet.has(id)) {
        const key = existingKeys.get(id)!
        if (minUnmoved === undefined || key < minUnmoved) {
          minUnmoved = key
        }
      }
    }

    let prev =
      firstDiff > 0 ? existingKeys.get(desired[firstDiff - 1])! : BIGINT_ZERO
    for (let i = firstDiff; i < n; i++) {
      const id = desired[i]
      const cur = existingKeys.get(id)!
      const upper = unmovedUpperBound[i]
      if (
        !movedSet.has(id) &&
        cur > prev &&
        (upper === undefined || cur < upper)
      ) {
        prev = cur
        continue
      }
      const assigned = prev + BIGINT_ONE
      this.setSortHandle(id, assigned.toString(16).toUpperCase())
      prev = assigned
    }
  }
}
