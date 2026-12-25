// IndexedDB with promises: what the storage of the app needs, and no more.
import { StorageFullError } from "../core/app-storage.ts";

/**
 * The result of a request. Awaiting it inside a transaction keeps that one
 * active, as long as nothing else is awaited in between.
 */
export function resultOf<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Resolves once `transaction` is complete; rejects when it was aborted. */
function completionOf(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}

/**
 * What core is told about a failed write. An exceeded quota comes as a
 * DOMException of that name, or in newer browsers as a class derived from it
 * that keeps the name.
 */
export function toWriteError(cause: unknown): unknown {
  return cause instanceof DOMException && cause.name === "QuotaExceededError"
    ? new StorageFullError({ cause })
    : cause;
}

/** The names of what a write fails with when the platform is the reason. */
const PLATFORM_FAILURES: readonly string[] = [
  // The connection has been closed.
  "InvalidStateError",
  // The browser has given the transaction up.
  "AbortError",
  // Reading or writing the disk has failed.
  "UnknownError",
];

/**
 * For a write that may stay undone, as a later one makes up for it: takes what
 * the platform fails with, and throws anything else again, because an error of
 * our own code has to be reported.
 */
export function ignorePlatformFailure(cause: unknown): void {
  const ofPlatform =
    cause instanceof StorageFullError ||
    (cause instanceof DOMException && PLATFORM_FAILURES.includes(cause.name));
  if (!ofPlatform) throw cause;
}

/** Aborts `transaction`, unless what went wrong has aborted it already. */
export function abort(transaction: IDBTransaction): void {
  try {
    transaction.abort();
  } catch {
    // Finished: there is nothing left to undo.
  }
}

/**
 * Runs `work` in one transaction on these stores and resolves with its result
 * once that is complete; a failure undoes all of it. `work` is called at once and
 * awaits nothing but its requests.
 */
export async function write<Result>(
  db: IDBDatabase,
  storeNames: readonly string[],
  work: (transaction: IDBTransaction) => Promise<Result>,
): Promise<Result> {
  const transaction = db.transaction([...storeNames], "readwrite");
  const working = work(transaction).catch((cause) => {
    // The browser would complete what was done before an error of our own code.
    abort(transaction);
    throw cause;
  });
  try {
    // Together, so that neither rejection is left without a handler.
    const [result] = await Promise.all([working, completionOf(transaction)]);
    return result;
  } catch (cause) {
    // When the browser aborts, a request only tells that; the reason is here.
    throw toWriteError(transaction.error ?? cause);
  }
}
