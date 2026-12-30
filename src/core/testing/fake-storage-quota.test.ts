import { describe, expect, it } from "vitest";
import { describeStorageQuotaContract } from "../storage-quota.contract.ts";
import { FakeStorageQuota } from "./fake-storage-quota.ts";

describeStorageQuotaContract("FakeStorageQuota", () => {
  const storageQuota = new FakeStorageQuota();
  return {
    storageQuota,
    async store(byteCount) {
      const { usage, quota } = await storageQuota.estimate();
      storageQuota.setSpace({ usage: usage + byteCount, quota });
    },
    grant: () => storageQuota.grantPersist(),
    refuse: () => storageQuota.refusePersist(),
    dispose() {},
  };
});

describe("FakeStorageQuota", () => {
  it("is empty with 10 GiB of quota and grants persistence by default", async () => {
    const storageQuota = new FakeStorageQuota();

    expect(await storageQuota.estimate()).toEqual({
      usage: 0,
      quota: 10_737_418_240,
    });
    expect(await storageQuota.persist()).toBe(true);
  });

  it("estimates the usage and quota it is set to", async () => {
    const storageQuota = new FakeStorageQuota();

    storageQuota.setSpace({ usage: 5, quota: 8 });

    expect(await storageQuota.estimate()).toEqual({ usage: 5, quota: 8 });
  });

  it("keeps storage persisted once granted, also when it refuses later", async () => {
    const storageQuota = new FakeStorageQuota();
    await storageQuota.persist();

    storageQuota.refusePersist();

    expect(await storageQuota.persist()).toBe(true);
  });

  it("counts how often persistence was asked for", async () => {
    const storageQuota = new FakeStorageQuota();
    await storageQuota.estimate();
    expect(storageQuota.persistRequests).toBe(0);

    await storageQuota.persist();
    await storageQuota.persist();

    expect(storageQuota.persistRequests).toBe(2);
  });

  it("rejects every later estimate once told to fail", async () => {
    const storageQuota = new FakeStorageQuota();
    const cause = new Error("no estimate");

    storageQuota.failEstimate(cause);

    await expect(storageQuota.estimate()).rejects.toBe(cause);
    await expect(storageQuota.estimate()).rejects.toBe(cause);
  });

  it("rejects every later persist once told to fail, and counts it", async () => {
    const storageQuota = new FakeStorageQuota();
    const cause = new Error("no persistence");

    storageQuota.failPersist(cause);

    await expect(storageQuota.persist()).rejects.toBe(cause);
    await expect(storageQuota.persist()).rejects.toBe(cause);
    expect(storageQuota.persistRequests).toBe(2);
  });

  it("holds up every later persist until released", async () => {
    const storageQuota = new FakeStorageQuota();
    const release = storageQuota.holdPersist();
    let done = 0;
    /** Counts the calls of persist that have ended. */
    const count = () => (done += 1);

    const first = storageQuota.persist().then(count);
    const second = storageQuota.persist().then(count);
    // Far more turns than a persist that is not held takes.
    for (let turn = 0; turn < 10; turn++) await Promise.resolve();
    expect(done).toBe(0);
    // Counted when asked, so that a test sees a request that is held.
    expect(storageQuota.persistRequests).toBe(2);

    release();
    await Promise.all([first, second]);
    expect(done).toBe(2);
  });
});
