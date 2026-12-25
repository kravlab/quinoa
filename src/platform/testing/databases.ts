// Databases of tests: a name for each, what is in them and how to delete them
// (QA-17).
import { resultOf } from "../indexed-db.ts";

/** A name that neither another test nor the app has. */
export function databaseName(): string {
  return `quinoa-test-${crypto.randomUUID()}`;
}

/**
 * All that an object store of an existing database holds, in the order of its
 * keys, for what no interface of core tells. It reads after every write that has
 * begun before it.
 */
export async function contentOf(
  name: string,
  storeName: string,
): Promise<unknown[]> {
  const db = await resultOf(indexedDB.open(name));
  try {
    return await resultOf(
      db.transaction(storeName).objectStore(storeName).getAll(),
    );
  } finally {
    db.close();
  }
}

/**
 * Deletes a database once every connection to it is closed: the browser waits for
 * them, so a test that forgets to close one runs into its time limit.
 */
export function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
