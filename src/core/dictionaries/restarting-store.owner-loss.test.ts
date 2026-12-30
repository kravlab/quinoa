// What happens to a DictionaryStore, its searches and its removals when the tab
// closes that did the work for it (DICT-2, DICT-20).
import { describe, expect, it, vi } from "vitest";
import { settled } from "../testing/app-harness.ts";
import { inSecondTab } from "../testing/second-tab.ts";
import { starDictFiles } from "../testing/stardict-files.ts";
import { importStarDict } from "./dictionary-store-harness.contract.ts";

describe("the loss of the owner", () => {
  it("opens the store again at once, also when no call waits, and is told to nobody (DICT-2)", async () => {
    const { fake, told, closeOwner } = await inSecondTab();

    closeOwner();
    await settled();

    expect(fake.opens).toBe(2);
    expect(told).toEqual([]);
  });

  it("has every call try once more that comes after a reopening that failed", async () => {
    const { fake, told, closeOwner, find } = await inSecondTab();
    const cause = new Error("in use");
    fake.failOpen(cause);
    closeOwner();
    await settled();
    expect(fake.opens).toBe(2);

    await expect(find()).rejects.toMatchObject({ reason: "owner-lost", cause });

    expect(fake.opens).toBe(3);
    fake.restore();
    expect(await find()).toHaveLength(1);
    expect(fake.opens).toBe(4);
    expect(told).toEqual([]);
  });

  it("opens the store again at once also when the new owner is lost at any moment of that", async () => {
    for (let turns = 0; turns < 60; turns++) {
      const { fake, replaceOwner, closeOwner, find } = await inSecondTab();
      await replaceOwner();
      for (let turn = 0; turn < turns; turn++) await Promise.resolve();

      closeOwner();
      await settled();

      const { opens } = fake;
      expect(await find()).toHaveLength(1);
      expect(fake.opens).toBe(opens);
      expect(fake.finds).toHaveLength(1);
    }
  });

  it("opens it only when an import has rejected that it ended, as the store removes the rest of it then (DICT-8)", async () => {
    const { fake, store, closeOwner, find } = await inSecondTab();
    const order: string[] = [];
    fake.holdImports(0.5);
    fake.holdFinds();
    const start = fake.import.bind(fake);
    vi.spyOn(fake, "import").mockImplementationOnce(async (...args) => {
      try {
        return await start(...args);
      } finally {
        await settled();
        order.push("rejected");
      }
    });
    const open = fake.open.bind(fake);
    vi.spyOn(fake, "open").mockImplementation((...args) => {
      order.push("opened");
      return open(...args);
    });
    // Neither ends by itself.
    void importStarDict(store, "a", starDictFiles()).catch(() => {});
    void find().catch(() => {});
    await settled();

    closeOwner();
    await settled();
    await settled();

    expect(order).toEqual(["rejected", "opened"]);
  });
});

describe("a search that the loss of the owner ends", () => {
  it("is repeated on the new owner, sharing its reopening with the others (DICT-20)", async () => {
    const { fake, told, replaceOwner, find } = await inSecondTab();
    const letGo = fake.holdFinds();
    const found = Promise.all([find(), find()]);
    await settled();

    await replaceOwner();
    letGo();

    expect(await found).toMatchObject([[{}], [{}]]);
    expect(fake.opens).toBe(2);
    expect(fake.finds).toHaveLength(4);
    expect(told).toEqual([]);
  });

  it.each([[["loss", "crash"] as const], [["crash", "loss"] as const]])(
    "is repeated once for each of %j, and the cause of the crash is told (DICT-20, ERR-14)",
    async (ends) => {
      const { fake, told, replaceOwner, find } = await inSecondTab();
      const letGo = fake.holdFinds();
      const found = find();
      for (const how of ends) {
        await settled();
        await replaceOwner(how);
      }
      letGo();

      expect(await found).toHaveLength(1);

      expect(fake.finds).toHaveLength(3);
      expect(told).toMatchObject([{ reason: "crashed" }]);
    },
  );

  it.each([
    { ends: ["loss", "loss"] as const, reason: "owner-lost", crashes: 0 },
    {
      ends: ["loss", "crash", "loss"] as const,
      reason: "owner-lost",
      crashes: 1,
    },
    // The search rejects with the second crash, so that is not told besides.
    {
      ends: ["loss", "crash", "crash"] as const,
      reason: "crashed",
      crashes: 1,
    },
  ])(
    "rejects as $reason after $ends",
    async ({ ends, reason, crashes }) => {
      const { fake, told, replaceOwner, find } = await inSecondTab();
      fake.holdFinds();
      const failed = expect(find()).rejects.toMatchObject({ reason });

      for (const how of ends) {
        await settled();
        await replaceOwner(how);
      }

      await failed;
      expect(fake.finds).toHaveLength(ends.length);
      expect(told).toHaveLength(crashes);
    },
    1000,
  );

  it("gives up at once when it is cancelled while the store opens again (ARCH-23)", async () => {
    const { fake, closeOwner, find } = await inSecondTab();
    fake.holdFinds();
    const controller = new AbortController();
    const cancelled = find(controller.signal);
    await settled();
    fake.holdOpen();
    closeOwner();
    await settled();
    const reason = { because: "another Word" };

    controller.abort(reason);

    await expect(cancelled).rejects.toBe(reason);
    expect(fake.finds).toHaveLength(1);
  }, 1000);
});

describe("a removal that the loss of the owner ends", () => {
  it("is repeated on the new owner (DICT-20)", async () => {
    const { fake, store, closeOwner } = await inSecondTab();
    const remove = fake.remove.bind(fake);
    const removals = vi.spyOn(fake, "remove").mockImplementationOnce((id) => {
      closeOwner();
      return remove(id);
    });

    await store.remove("kept");

    expect(removals).toHaveBeenCalledTimes(2);
    expect(fake.ids).toEqual([]);
  });
});
