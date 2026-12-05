import { AcDbObjectId } from '../../base/index.js'

/**
 * Thrown when a transaction cannot resolve an object ID through the database.
 *
 * Editor shortcuts such as {@link AcDbDatabase.openObjectForRead} catch this
 * error and return `undefined` so soft-pointers and dangling handles stay
 * consistent with {@link AcDbDatabase.getObjectById}.
 */
export class AcDbLookupObjectNotFoundError extends Error {
  readonly objectId: AcDbObjectId

  constructor(objectId: AcDbObjectId) {
    super(`lookupObject(${objectId}) not found`)
    this.name = 'AcDbLookupObjectNotFoundError'
    this.objectId = objectId
    // Ensure `instanceof` works when TypeScript emits down-level constructors.
    Object.setPrototypeOf(this, new.target.prototype)
  }

  /**
   * Returns true when `error` is a lookup miss, including across duplicate
   * module instances where `instanceof` alone would fail.
   */
  static is(error: unknown): error is AcDbLookupObjectNotFoundError {
    return (
      error instanceof AcDbLookupObjectNotFoundError ||
      (typeof error === 'object' &&
        error !== null &&
        (error as Error).name === 'AcDbLookupObjectNotFoundError')
    )
  }
}
