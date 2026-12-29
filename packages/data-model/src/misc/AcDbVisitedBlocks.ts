import type { AcDbBlockTableRecord } from '../database/AcDbBlockTableRecord.js'
import type { AcDbEntity } from '../entity/AcDbEntity.js'

/**
 * Blocks whose content is being visited, from the outermost one in.
 *
 * A damaged file may hold a block that inserts itself, directly or through
 * other blocks. Such a block is left out where its own content leads back to
 * it. Each kind of visit has its own list, because one may run inside another:
 * a multileader measures its arrowhead block while it is drawn.
 */
export type AcDbOpenBlocks = AcDbBlockTableRecord[]

/** Blocks being drawn. */
export const acdbDrawnBlocks: AcDbOpenBlocks = []
/** Blocks whose extents are being added up. */
export const acdbMeasuredBlocks: AcDbOpenBlocks = []
/** Blocks whose intersection curves are being collected. */
export const acdbIntersectedBlocks: AcDbOpenBlocks = []
/** Blocks whose object snap points are being collected. */
export const acdbSnappedBlocks: AcDbOpenBlocks = []

const _recursiveBlocks = new WeakSet<AcDbBlockTableRecord>()

/**
 * Adds a block to the open ones, unless it is open already. Callers must set
 * the length of `openBlocks` back when they are done, also after an exception.
 *
 * @param openBlocks - Blocks being visited
 * @param block - Block to visit
 * @returns `false` when the block is reached from its own content and must be
 *   left out
 */
export function acdbOpenBlock(
  openBlocks: AcDbOpenBlocks,
  block: AcDbBlockTableRecord
): boolean {
  const index = openBlocks.indexOf(block)
  if (index < 0) {
    openBlocks.push(block)
    return true
  }
  // Every block from there on is part of the cycle.
  for (let i = index; i < openBlocks.length; i++) {
    _recursiveBlocks.add(openBlocks[i])
  }
  return false
}

/** Returns whether a visit has found that `block` leads back to itself. */
export function acdbIsRecursiveBlock(block: AcDbBlockTableRecord): boolean {
  return _recursiveBlocks.has(block)
}

/**
 * Calls `visit` for every entity of a block, or for none when the block is
 * reached from its own content.
 *
 * @param openBlocks - Blocks being visited
 * @param block - Block to visit
 * @param visit - Called for each entity
 */
export function acdbVisitBlock(
  openBlocks: AcDbOpenBlocks,
  block: AcDbBlockTableRecord,
  visit: (entity: AcDbEntity) => void
) {
  const depth = openBlocks.length
  if (!acdbOpenBlock(openBlocks, block)) return
  try {
    for (const entity of block.newIterator()) visit(entity)
  } finally {
    openBlocks.length = depth
  }
}
