// What every StorageQuota must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
import { describe, expect, it, onTestFinished } from "vitest";
import type { StorageQuota } from "./storage-quota.ts";

/** A StorageQuota of an origin whose storage is not persisted. */
export interface StorageQuotaHarness {
  readonly storageQuota: StorageQuota;
  /** Makes the origin keep `byteCount` more bytes. */
  store(byteCount: number): Promise<void>;
  /** Makes the browser grant persistent storage when asked from now on. */
  grant(): void | Promise<void>;
  /** Makes the browser refuse it when asked from now on. */
  refuse(): void | Promise<void>;
  /** Undoes what the harness stored and set; runs after every test. */
  dispose(): void | Promise<void>;
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeStorageQuotaContract(
  name: string,
  setup: () => StorageQuotaHarness | Promise<StorageQuotaHarness>,
): void {
  /** A harness that is disposed of when the test ends. */
  const start = async () => {
    const harness = await setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

  describe(`${name} as StorageQuota`, () => {
    it("estimates whole bytes, with the usage within the quota", async () => {
      const { storageQuota } = await start();

      const { usage, quota } = await storageQuota.estimate();

      expect(Number.isSafeInteger(usage)).toBe(true);
      expect(Number.isSafeInteger(quota)).toBe(true);
      expect(usage).toBeGreaterThanOrEqual(0);
      expect(usage).toBeLessThanOrEqual(quota);
    });

    // At least: a browser adds what it keeps about each file.
    it("counts what the origin stores in the usage", async () => {
      const { storageQuota, store } = await start();
      const before = await storageQuota.estimate();

      await store(1_000_000);

      const after = await storageQuota.estimate();
      expect(after.usage - before.usage).toBeGreaterThanOrEqual(1_000_000);
    });

    it("persists the storage when the browser grants it", async () => {
      const { storageQuota, grant } = await start();
      await grant();

      expect(await storageQuota.persist()).toBe(true);
    });

    it("answers true again for storage persisted before", async () => {
      const { storageQuota, grant } = await start();
      await grant();
      await storageQuota.persist();

      expect(await storageQuota.persist()).toBe(true);
    });

    // A refusal is an answer, not a rejection.
    it("answers false when the browser refuses", async () => {
      const { storageQuota, refuse } = await start();
      await refuse();

      expect(await storageQuota.persist()).toBe(false);
    });
  });
}
