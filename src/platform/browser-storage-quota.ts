// StorageQuota of core on the storage manager of the browser.
import type { StorageQuota } from "../core/storage-quota.ts";

/** One is enough for the app: it holds no state of its own. */
export function createStorageQuota(): StorageQuota {
  return {
    /** The usage and quota of the origin; rejects when either is unknown. */
    async estimate() {
      const { usage, quota } = await navigator.storage.estimate();
      // The DOM makes both optional. Rejected rather than replaced: any number
      // here would claim that there is room for an import, or that there is none.
      if (usage === undefined || quota === undefined) {
        throw new Error(
          "The browser does not estimate the storage usage and quota.",
        );
      }
      return { usage, quota };
    },
    /** Asks to keep the storage for good; false when the browser refuses. */
    persist: () => navigator.storage.persist(),
  };
}
