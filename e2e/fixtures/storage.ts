// What the tests read of the storage of the app, beside the app.
import type { Page } from "@playwright/test";

/**
 * The contents of the records in one object store of the app's database, read
 * beside the app: a test waits for a write by what has arrived there.
 */
export const storedIn = (
  page: Page,
  store: "app-settings" | "video-states" | "dictionary-list",
) =>
  page.evaluate(async (store) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("quinoa");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise<{ record: { content: unknown } }[]>(
      (resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    db.close();
    return rows.map(({ record }) => record.content);
  }, store);
