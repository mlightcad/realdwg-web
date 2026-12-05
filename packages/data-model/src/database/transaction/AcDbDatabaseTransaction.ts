import { AcDbObject, AcDbObjectId } from '../../base/index.js'
import { AcDbDatabase } from '../AcDbDatabase.js'
import { AcDbLookupObjectNotFoundError } from './AcDbLookupObjectNotFoundError.js'
import { AcDbTransaction } from './AcDbTransaction.js'

/**
 * Database-bound transaction with object lookup through {@link AcDbDatabase}.
 *
 * Created by {@link AcDbDatabaseTransactionManager.startTransaction} and
 * returned from {@link AcDbDatabaseTransactionManager.runUndoable}.
 */
export class AcDbDatabaseTransaction extends AcDbTransaction {
  /**
   * @param database - Database whose objects are opened and recorded
   */
  constructor(private readonly database: AcDbDatabase) {
    super()
  }

  /**
   * Resolves an object ID through the owning database.
   *
   * @param objectId - Identifier of the object to open
   * @param openErased - Reserved for erased-object support
   * @returns The matching live object
   * @throws {@link AcDbLookupObjectNotFoundError} when the object cannot be found
   */
  protected override lookupObject<T extends AcDbObject>(
    objectId: AcDbObjectId,
    openErased: boolean
  ): T {
    const obj = this.database.getObjectById(objectId, openErased)
    if (!obj) {
      throw new AcDbLookupObjectNotFoundError(objectId)
    }
    return obj as T
  }
}
