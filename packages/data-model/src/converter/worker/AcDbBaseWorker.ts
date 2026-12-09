/**
 * Base class for worker scripts that handles all message passing
 * Users only need to implement the executeTask method
 */

/// <reference lib="webworker" />

import {
  ACDB_DWG_CONVERTER_LICENSE_ERROR_NAME,
  acdbClassifyDwgConverterLicenseMessage,
  acdbClassifyDwgConverterLicenseMessageOrInvalid,
  acdbIsDwgConverterLicenseCode
} from './AcDbDwgConverterLicense.js'

/** Message sent from the main thread to a worker task. */
export interface AcDbWorkerMessage<TInput = unknown> {
  /** Unique task identifier used to correlate the response. */
  id: string
  /** Task input payload. */
  input: TInput
}

/**
 * Machine-readable error category for worker failures.
 *
 * - `worker_oom` — postMessage failed due to memory or clone limits
 * - `worker_timeout` — task exceeded the configured timeout (main thread)
 * - `worker_error` — generic worker or postMessage failure
 * - `license_expired` — DWG converter evaluation period has ended
 * - `license_invalid` — DWG converter license key is missing, malformed, expired, or invalid
 */
export type AcDbWorkerErrorCode =
  | 'worker_oom'
  | 'worker_timeout'
  | 'worker_error'
  | 'license_expired'
  | 'license_invalid'

/**
 * Substrings matched against worker / WASM error messages to detect OOM.
 *
 * Shared by {@link AcDbBaseWorker} and {@link AcDbOpenDatabaseError} so worker
 * `errorCode` classification stays aligned with main-thread heuristics.
 */
export const ACDB_WORKER_OOM_PATTERNS = [
  'out of memory',
  'data cannot be cloned',
  'allocation failed',
  'memory access out of bounds'
] as const

/**
 * Returns `true` when the message indicates a worker / WASM out-of-memory failure.
 *
 * @param message - Worker, postMessage, or parse error text to inspect
 */
export function acdbIsWorkerOutOfMemoryMessage(message: string): boolean {
  const lower = message.toLowerCase()
  return ACDB_WORKER_OOM_PATTERNS.some(pattern => lower.includes(pattern))
}

/** Response posted back to the main thread after a worker task completes. */
export interface AcDbWorkerResponse<TOutput = unknown> {
  /** Task identifier matching the originating {@link AcDbWorkerMessage.id}. */
  id: string
  /** Whether the task completed without throwing. */
  success: boolean
  /** Task result when {@link success} is true. */
  data?: TOutput
  /** Human-readable error message when {@link success} is false. */
  error?: string
  /** Structured error category when {@link success} is false. */
  errorCode?: AcDbWorkerErrorCode
}

interface AcDbWorkerMessagePort {
  onmessage: ((event: MessageEvent<AcDbWorkerMessage<unknown>>) => void) | null
  postMessage(message: unknown, transfer?: Transferable[]): void
}

/**
 * Worker global used by both browser Dedicated Workers (`self`) and any
 * runtime where `globalThis` is the message port. Main-thread Node has neither.
 */
function acdbWorkerMessagePort(): AcDbWorkerMessagePort {
  const scope = globalThis as Partial<AcDbWorkerMessagePort>
  if (typeof scope.postMessage !== 'function') {
    throw new Error('Worker messaging is not available in this runtime')
  }
  return scope as AcDbWorkerMessagePort
}

/**
 * Base class for worker scripts
 * Handles all message passing - users only need to implement executeTask
 */
export abstract class AcDbBaseWorker<TInput = unknown, TOutput = unknown> {
  constructor() {
    this.setupMessageHandler()
  }

  /**
   * Set up message handler - called automatically
   */
  private setupMessageHandler(): void {
    acdbWorkerMessagePort().onmessage = async event => {
      const workerEvent = event as MessageEvent<AcDbWorkerMessage<TInput>>
      const { id, input } = workerEvent.data

      try {
        const result = await this.executeTask(input)
        this.sendResponse(id, true, result)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        this.sendResponse(
          id,
          false,
          undefined,
          message,
          this.classifyTaskError(error, message)
        )
      }
    }
  }

  /**
   * Send response back to the main thread.
   *
   * When {@link collectTransferables} returns ArrayBuffers that appear in
   * `data`, they are moved (not copied) across the worker boundary — critical
   * for DWG results that embed large OLE / ACIS byte arrays.
   */
  private sendResponse(
    id: string,
    success: boolean,
    data?: TOutput,
    error?: string,
    errorCode?: AcDbWorkerErrorCode
  ): void {
    const response: AcDbWorkerResponse<TOutput> = {
      id,
      success,
      data,
      error,
      errorCode
    }

    try {
      const transfer =
        success && data !== undefined
          ? this.dedupeTransferables(this.collectTransferables(data))
          : []
      if (transfer.length > 0) {
        acdbWorkerMessagePort().postMessage(response, transfer)
      } else {
        acdbWorkerMessagePort().postMessage(response)
      }
    } catch (postError) {
      const message =
        postError instanceof Error ? postError.message : String(postError)
      acdbWorkerMessagePort().postMessage({
        id,
        success: false,
        error: message,
        errorCode: this.classifyPostMessageError(message)
      })
    }
  }

  /**
   * Optional hook: return ArrayBuffers owned by `result` that should be
   * transferred (zero-copy) to the main thread.
   *
   * Default returns none — structuredClone copies the whole payload. Override
   * in parsers that embed large binary blobs (OLE, SAB, thumbnails).
   */
  protected collectTransferables(_result: TOutput): Transferable[] {
    return []
  }

  private dedupeTransferables(items: Transferable[]): Transferable[] {
    if (items.length <= 1) {
      return items
    }
    const seen = new Set<Transferable>()
    const out: Transferable[] = []
    for (const item of items) {
      if (seen.has(item)) continue
      // Skip already-detached buffers (byteLength 0 after a prior transfer).
      if (item instanceof ArrayBuffer && item.byteLength === 0) continue
      seen.add(item)
      out.push(item)
    }
    return out
  }

  /**
   * Map a thrown worker task error to a structured error code.
   *
   * Prefers a structured `code` on the error (for example license failures),
   * then the error name, then message heuristics.
   */
  private classifyTaskError(
    error: unknown,
    message: string
  ): AcDbWorkerErrorCode {
    if (error instanceof Error) {
      const code = (error as { code?: unknown }).code
      if (acdbIsDwgConverterLicenseCode(code)) {
        return code
      }
      if (error.name === ACDB_DWG_CONVERTER_LICENSE_ERROR_NAME) {
        return acdbClassifyDwgConverterLicenseMessageOrInvalid(message)
      }
    }

    const licenseCode = acdbClassifyDwgConverterLicenseMessage(message)
    if (licenseCode) {
      return licenseCode
    }

    return this.classifyPostMessageError(message)
  }

  /**
   * Map a worker / postMessage failure message to a structured error code.
   *
   * Uses {@link acdbIsWorkerOutOfMemoryMessage} so WASM faults such as
   * `memory access out of bounds` are reported as `worker_oom`, not a generic
   * `worker_error`.
   */
  private classifyPostMessageError(message: string): AcDbWorkerErrorCode {
    if (acdbIsWorkerOutOfMemoryMessage(message)) {
      return 'worker_oom'
    }
    if (message.toLowerCase().includes('timed out')) {
      return 'worker_timeout'
    }
    return 'worker_error'
  }

  /**
   * Execute the actual task - users must implement this
   * @param input - Input data for the task
   * @returns Promise or direct result
   */
  protected abstract executeTask(input: TInput): Promise<TOutput> | TOutput
}
