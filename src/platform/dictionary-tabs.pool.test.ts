// The DictionaryStore of platform in several tabs, of which one has the pool
// (DICT-2): the contract, and what it cannot see.
import { describe, expect, it, vi } from "vitest";
import {
  findIn,
  importStarDict,
  pickedFiles,
  small,
} from "../core/dictionaries/dictionary-store-harness.contract.ts";
import { describeDictionaryStoreTabsContract } from "../core/dictionaries/dictionary-store-tabs.contract.ts";
import {
  expectNothingUncaught,
  filesOf,
  startPool,
  usePool,
} from "./testing/dictionary-pools.ts";
import { locksOf } from "./testing/pool-files.ts";
import { countOwners, openWithLateErrors } from "./testing/tab-workers.ts";
import { tabNames } from "./worker/pool-tabs.ts";

describeDictionaryStoreTabsContract("WorkerDictionaryStore", () => {
  const harness = startPool();
  return Promise.resolve({
    ...harness,
    async dispose() {
      await harness.dispose();
      expectNothingUncaught(harness);
    },
  });
});

describe("the owner of the pool", () => {
  it("is one of the tabs that open at the same moment", async () => {
    const harness = usePool();
    const { open, owners } = countOwners();
    const stores = await Promise.all(Array.from({ length: 4 }, harness.beside));

    const listed = await Promise.all(stores.map((store) => open(store)));

    expect(listed).toEqual(
      stores.map(() => ({ dictionaries: [], damaged: [] })),
    );
    expect(await owners()).toBe(1);
    await importStarDict(stores[3]!, "a", await pickedFiles(harness));
    for (const store of stores) {
      expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
    }
    expect(await owners()).toBe(1);
    expectNothingUncaught(harness);
  });

  it("is a single new one when the old one closes before two others", async () => {
    const harness = usePool();
    const { open, owners } = countOwners();
    const first = await harness.visit();
    await open(first);
    await importStarDict(first, "kept", await pickedFiles(harness));
    const told: unknown[] = [];
    const reopened: Promise<unknown>[] = [];
    for (const store of [await harness.beside(), await harness.beside()]) {
      let reopen!: (opened: Promise<unknown>) => void;
      reopened.push(new Promise((resolve) => (reopen = resolve)));
      // Opens again as soon as it is told.
      await open(store, (cause) => {
        told.push(cause);
        reopen(open(store));
      });
    }
    expect(await owners()).toBe(1);

    await harness.leave(first);

    const kept = { dictionaries: [small("kept")], damaged: [] };
    expect(await Promise.all(reopened)).toEqual([kept, kept]);
    expect(told).toMatchObject([
      { reason: "owner-lost" },
      { reason: "owner-lost" },
    ]);
    expect(await owners()).toBe(2);
    expectNothingUncaught(harness);
  });
});

describe("an error in the owner's Worker that no call meets", () => {
  /** The owner and a second tab, with what both were told of a crash. */
  async function start() {
    const harness = usePool();
    const told: unknown[] = [];
    const first = await harness.visit();
    const fail = await openWithLateErrors(first, () => told.push("first"));
    const second = await harness.beside();
    await second.open((cause) => told.push(cause));
    return { harness, told, fail, second };
  }

  it("is a crash for all tabs when it is a trap of SQLite", async () => {
    const { harness, told, fail } = await start();

    fail("trap");

    await vi.waitFor(() => expect(told).toHaveLength(2));
    expect(told).toContain("first");
    expect(told).toContainEqual(
      expect.objectContaining({
        reason: "crashed",
        cause: expect.objectContaining({ message: "a late trap" }),
      }),
    );
    expectNothingUncaught(harness);
  });

  it("is told to the page of the owner alone when it is a bug (ERR-14)", async () => {
    const { harness, told, fail, second } = await start();

    fail("bug");

    await vi.waitFor(() => expect(harness.uncaught).not.toEqual([]));
    // Answered after everything that the owner had sent before.
    await second.remove("none");
    expect(harness.uncaught).toMatchObject([
      { name: "RangeError", message: "a late error" },
    ]);
    expect(told).toEqual([]);
  });
});

describe("a tab that closes", () => {
  it("leaves no file of its import in the pool", async () => {
    const harness = usePool();
    const first = await harness.visit();
    await first.open();
    const second = await harness.beside();
    await second.open();
    const { ended } = await harness.startEndless(second);
    void ended.catch(() => {});

    await harness.leave(second);

    // It gets its turn only after the other one.
    await importStarDict(first, "last", await pickedFiles(harness));
    await harness.close();
    expect(await filesOf(harness.pool)).toHaveLength(1);
    expectNothingUncaught(harness);
  });
});

describe("the locks of the tabs", () => {
  it("are gone with their tab, and the owner's is waited for by none", async () => {
    const harness = usePool();
    const { ownerLock, lifeLock } = tabNames(harness.pool.poolName);
    const life = expect.stringContaining(lifeLock(""));
    /** Waits for exactly these locks, as the browser changes them a moment late. */
    const seeLocks = (locks: { held: unknown[]; pending: unknown[] }) =>
      vi.waitFor(async () => {
        const { held, pending } = await locksOf(harness.pool);
        const all = { held: held.sort(), pending: pending.sort() };
        expect(all).toEqual(locks);
      });
    const first = await harness.visit();
    await first.open();
    const second = await harness.beside();
    await second.open();

    // Each of the two waits for the end of the other one.
    await seeLocks({ held: [life, life, ownerLock], pending: [life, life] });

    await harness.leave(second);
    await seeLocks({ held: [life, ownerLock], pending: [] });
    await harness.leave(first);
    await seeLocks({ held: [], pending: [] });
  });
});

describe("a tab that opens the pool", () => {
  // The first tab waits as well, as `dictionary-crash.pool.test.ts` checks.
  it("waits for the files when it had to wait for another tab", async () => {
    const harness = usePool();
    const first = await harness.visit();
    await first.open();
    await importStarDict(first, "kept", await pickedFiles(harness));
    first.close();
    const release = await harness.makeUnavailable();
    // It is chosen, but waits for the files.
    const refused = expect(first.open()).rejects.toThrow("is closed");
    const { ownerLock } = tabNames(harness.pool.poolName);
    /** Waits until a Worker has got or asked for the owner lock, to go on then. */
    const seeLock = (kind: "held" | "pending") =>
      vi.waitFor(async () => {
        expect((await locksOf(harness.pool))[kind]).toContain(ownerLock);
      });
    await seeLock("held");
    const second = await harness.beside();
    const opened = second.open().catch((cause: unknown) => cause);
    await seeLock("pending");

    await harness.leave(first);
    await refused;
    await new Promise((resolve) => setTimeout(resolve, 500));
    await release();

    expect(await opened).toEqual({
      dictionaries: [small("kept")],
      damaged: [],
    });
    expectNothingUncaught(harness);
  });
});
