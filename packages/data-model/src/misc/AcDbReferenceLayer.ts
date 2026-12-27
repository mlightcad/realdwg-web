import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import type { AcDbLayerTableRecord } from '../database/AcDbLayerTableRecord.js'
import type { AcDbEntity } from '../entity/AcDbEntity.js'
import { ByLayer } from './AcDbConstants.js'

/**
 * State of one block while its entities are drawn.
 *
 * An entity on layer 0 of a block belongs to the layer of the entity that
 * references the block. ByLayer properties of such an entity are therefore not
 * known from the entity alone when it draws a block of its own (a nested
 * INSERT, a dimension, ...).
 */
export interface AcDbReferenceLayerScope {
  /** Layer that layer 0 stands for, or `undefined` when it is not known. */
  readonly layer?: AcDbLayerTableRecord
  /** Whether the graphics drawn so far depend on {@link layer}. */
  isUsed: boolean
}

/** Properties of a reference that may be ByLayer, and its layer. */
export type AcDbReferenceProperties = Partial<
  Pick<AcDbEntity, 'layer' | 'color' | 'lineType' | 'lineWeight'>
>

/** Properties that ByBlock content takes from the entity referencing it. */
export interface AcDbByBlockUsage {
  color?: boolean
  lineStyle?: boolean
  /** The content itself depends on what layer 0 stands for. */
  layer?: boolean
}

let _scope: AcDbReferenceLayerScope | undefined

/** Returns the scope of the block being drawn, `undefined` outside blocks. */
export function acdbReferenceLayerScope() {
  return _scope
}

/**
 * Replaces the current scope. Callers must restore the previous one when the
 * entities of the block are drawn, also after an exception.
 *
 * @param scope - Scope to enter, or a scope to restore
 */
export function acdbSetReferenceLayerScope(
  scope: AcDbReferenceLayerScope | undefined
) {
  _scope = scope
}

/**
 * Records that the block being drawn depends on the layer of its reference if
 * `owner`, an entity of that block, passes on properties of that layer.
 *
 * @param owner - Entity that references the content
 * @param usage - What the content takes from `owner`
 */
export function acdbTrackReferenceLayer(
  owner: AcDbReferenceProperties,
  usage: AcDbByBlockUsage
) {
  if (!_scope || _scope.isUsed || owner.layer !== '0') return
  _scope.isUsed =
    !!usage.layer ||
    (!!usage.color && !!owner.color?.isByLayer) ||
    (!!usage.lineStyle &&
      (owner.lineType === ByLayer ||
        owner.lineWeight === AcGiLineWeight.ByLayer))
}
