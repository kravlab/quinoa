// The StorageQuota of platform in Chrome.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { cdp } from "vitest/browser";
import {
  describeStorageQuotaContract,
  type StorageQuotaHarness,
} from "../core/storage-quota.contract.ts";
import { createStorageQuota } from "./browser-storage-quota.ts";
import { temporaryDirectory, writeFile } from "./testing/opfs.ts";

/**
 * A harness on the storage of the browser, which grants and refuses persistence
 * as the DevTools protocol tells it to.
 */
async function startBrowserStorage(): Promise<StorageQuotaHarness> {
  // Vitest types it only beside Node's types, which the page must not see.
  const session = cdp() as {
    send(method: string, params?: object): Promise<unknown>;
  };
  // Without it the protocol speaks of the browser's own context, not of the one
  // the tests run in.
  const { targetInfo } = (await session.send("Target.getTargetInfo")) as {
    targetInfo: { browserContextId: string };
  };
  const { browserContextId } = targetInfo;
  /** Answers every later request for persistent storage with `setting`. */
  const answer = async (setting: "granted" | "denied") => {
    await session.send("Browser.setPermission", {
      browserContextId,
      origin: location.origin,
      permission: { name: "persistent-storage" },
      setting,
    });
  };
  return {
    storageQuota: createStorageQuota(),
    async store(byteCount) {
      const directory = await temporaryDirectory();
      await writeFile(directory, "stored", new Uint8Array(byteCount));
    },
    grant: () => answer("granted"),
    refuse: () => answer("denied"),
    // Also takes back the persistence that was granted.
    async dispose() {
      await session.send("Browser.resetPermissions", { browserContextId });
    },
  };
}

describeStorageQuotaContract("createStorageQuota", startBrowserStorage);

describe("createStorageQuota", () => {
  // Chrome under the protocol says storage is persisted before it is asked, so
  // the contract cannot tell asking from only looking.
  it("asks the browser for persistent storage", async () => {
    const persist = vi.spyOn(navigator.storage, "persist");
    onTestFinished(() => persist.mockRestore());

    await createStorageQuota().persist();

    expect(persist).toHaveBeenCalledOnce();
  });

  // The DOM allows it, though Chrome gives both: a number made up in its place
  // would tell that there is room, or that there is none.
  it.each([{ quota: 10_000 }, { usage: 5 }])(
    "rejects an estimate of the browser that is only %o",
    async (given) => {
      const estimate = vi
        .spyOn(navigator.storage, "estimate")
        .mockResolvedValue(given);
      onTestFinished(() => estimate.mockRestore());

      await expect(createStorageQuota().estimate()).rejects.toThrow(
        "The browser does not estimate the storage usage and quota.",
      );
    },
  );
});
