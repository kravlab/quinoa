// The storage quota seam of ARCH-19.

/** What the app's origin keeps and may keep, both in whole bytes. */
export interface StorageSpace {
  readonly usage: number;
  readonly quota: number;
}

/** The storage of the app's origin; when it is asked is policy of core. */
export interface StorageQuota {
  /**
   * How much the origin keeps and may keep, as the browser estimates it, for the
   * free space an import needs (DICT-9). Rejects when the browser cannot tell.
   */
  estimate(): Promise<StorageSpace>;
  /**
   * Asks the browser to keep the origin's storage until the user removes it
   * (STORE-17). Resolves with whether it is persisted, also when it was so
   * before; a refusal is false, not a rejection.
   */
  persist(): Promise<boolean>;
}
