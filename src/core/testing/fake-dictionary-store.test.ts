import { describe, expect, it } from "vitest";
import { describeDictionaryStoreContract } from "../dictionaries/dictionary-store.contract.ts";
import {
  findIn,
  startImport,
  type DictionaryStoreHarness,
} from "../dictionaries/dictionary-store-harness.contract.ts";
import { describeDictionaryStoreTabsContract } from "../dictionaries/dictionary-store-tabs.contract.ts";
import { FakeDictionaryPool } from "./fake-dictionary-pool.ts";
import { FakeDictionaryStore } from "./fake-dictionary-store.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { starDictFiles } from "./stardict-files.ts";

/** A harness whose every visit is on the same store. */
const harnessOf = (store: FakeDictionaryStore): DictionaryStoreHarness => ({
  visit: () => Promise.resolve(store),
  pickedFile: (name, bytes) => new FakePickedFile(name, bytes),
  unreadableFile(name) {
    const file = new FakePickedFile(name);
    file.makeUnreadable();
    return Promise.resolve(file);
  },
  fillStorage() {
    store.fillUp();
    return Promise.resolve(async () => store.restore());
  },
  makeUnavailable() {
    store.failOpen(new Error("In use."));
    return Promise.resolve(async () => store.restore());
  },
  damage: async (id) => store.damage(id),
  async damageForSearch(id) {
    store.damage(id);
    return store;
  },
  async visitAndCrash(onCrash) {
    await store.open(onCrash);
    return { store, crash: async () => store.crash() };
  },
  async visitAndFailRemovals() {
    await store.open();
    const cause = new Error("A fake failure.");
    return { store, failRemovals: async () => store.failRemovals(cause) };
  },
  dispose() {},
});

describeDictionaryStoreContract("FakeDictionaryStore", async () =>
  harnessOf(new FakeDictionaryStore()),
);

describeDictionaryStoreTabsContract("FakeDictionaryStore", async () => {
  const pool = new FakeDictionaryPool();
  return {
    ...harnessOf(new FakeDictionaryStore(pool)),
    beside: async () => new FakeDictionaryStore(pool),
    leave: async (store) => (store as FakeDictionaryStore).close(),
    startEndless(store, signal) {
      (store as FakeDictionaryStore).holdImports(0.5);
      const files = starDictFiles();
      const job = { id: "endless", format: "stardict", files };
      return startImport(store, job, signal);
    },
  };
});

describe("FakeDictionaryStore", () => {
  /** The job of a small dictionary. */
  const JOB = { id: "a", format: "stardict", files: starDictFiles() };

  /** Starts to import it; gives the progress and the end as well. */
  function startImport(store: FakeDictionaryStore) {
    const controller = new AbortController();
    const told: number[] = [];
    const ended = store.import(JOB, {
      signal: controller.signal,
      onProgress: (share) => told.push(share),
    });
    return { controller, told, ended };
  }

  it("fails every import once told to, until restored", async () => {
    const store = new FakeDictionaryStore();
    const cause = new Error("A bug.");
    store.failImports(cause);

    await expect(startImport(store).ended).rejects.toBe(cause);
    expect(store.ids).toEqual([]);

    store.restore();
    await startImport(store).ended;
    expect(store.ids).toEqual(["a"]);
  });

  it("holds an import at a progress until it is let go", async () => {
    const store = new FakeDictionaryStore();
    const letGo = store.holdImports(0.99);

    const { told, ended } = startImport(store);
    // Far more turns than an import that is not held takes.
    for (let turn = 0; turn < 100; turn += 1) await Promise.resolve();
    expect(told).toEqual([0.99]);
    expect(store.ids).toEqual([]);

    letGo();
    await ended;
    // The shares below, which the files really give, would fall.
    expect(told).toEqual([0.99, 1]);
    expect(store.ids).toEqual(["a"]);
  });

  it("gives up a held import when the signal fires", async () => {
    const store = new FakeDictionaryStore();
    store.holdImports(0.5);
    const { controller, ended } = startImport(store);
    const reason = new Error("cancelled");

    controller.abort(reason);

    await expect(ended).rejects.toBe(reason);
    expect(store.ids).toEqual([]);
  }, 1000);

  it("ends a held import when it crashes", async () => {
    const store = new FakeDictionaryStore();
    store.holdImports(0.5);
    const { ended } = startImport(store);

    store.crash();

    await expect(ended).rejects.toMatchObject({ reason: "crashed" });
    expect(store.ids).toEqual([]);
  }, 1000);

  /** An open store with the dictionary "a". */
  async function storeWithOne() {
    const store = new FakeDictionaryStore();
    await store.open();
    await startImport(store).ended;
    return store;
  }

  it("fails every search once told to, until restored", async () => {
    const store = await storeWithOne();
    const cause = new Error("A bug.");
    store.failFinds(cause);

    await expect(findIn(store, "a", "primary", "ab")).rejects.toBe(cause);

    store.restore();
    expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
  });

  it("fails every removal once told to, until restored", async () => {
    const store = await storeWithOne();
    const cause = new Error("A bug.");
    store.failRemovals(cause);

    await expect(store.remove("a")).rejects.toBe(cause);
    expect(store.ids).toEqual(["a"]);

    store.restore();
    await store.remove("a");
    expect(store.ids).toEqual([]);
  });

  it("fails every listing once told to, until restored", async () => {
    const store = await storeWithOne();
    const cause = new Error("A bug.");
    store.failLists(cause);

    await expect(store.list()).rejects.toBe(cause);

    store.restore();
    expect((await store.list()).dictionaries).toHaveLength(1);
  });

  it("counts how often it was opened", async () => {
    const store = new FakeDictionaryStore();
    expect(store.opens).toBe(0);
    await store.open();
    store.failOpen(new Error("In use."));

    await expect(store.open()).rejects.toThrow();

    expect(store.opens).toBe(2);
  });

  it("holds every opening until they are let go, also one that fails", async () => {
    const store = new FakeDictionaryStore();
    const letGo = store.holdOpen();
    const ended: string[] = [];
    const first = store.open().then(() => ended.push("opened"));
    for (let turn = 0; turn < 100; turn += 1) await Promise.resolve();
    expect(ended).toEqual([]);

    store.failOpen(new Error("In use."));
    letGo();

    await expect(first).rejects.toThrow("In use.");
    store.restore();
    await expect(store.open()).resolves.toBeDefined();
  });

  it("keeps what it was asked to search, in the order of the calls", async () => {
    const store = await storeWithOne();
    store.crash();
    await expect(findIn(store, "a", "primary", "ab")).rejects.toThrow();
    await store.open();
    await findIn(store, "a", "secondary", "cd");

    expect(store.finds).toEqual([
      { dictionary: "a", by: "primary", key: "ab" },
      { dictionary: "a", by: "secondary", key: "cd" },
    ]);
  });

  it("holds every search until they are let go", async () => {
    const store = await storeWithOne();
    const letGo = store.holdFinds();
    let found: unknown = null;

    const ended = findIn(store, "a", "primary", "ab").then(
      (articles) => (found = articles),
    );
    for (let turn = 0; turn < 100; turn += 1) await Promise.resolve();
    expect(found).toBeNull();

    letGo();
    expect(await ended).toHaveLength(1);
    expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
  });

  it("holds every listing until they are let go, which gives what is there then", async () => {
    const store = await storeWithOne();
    const letGo = store.holdLists();
    let listed: unknown = null;

    const ended = store.list().then((stored) => (listed = stored));
    for (let turn = 0; turn < 100; turn += 1) await Promise.resolve();
    expect(listed).toBeNull();
    await store.remove("a");

    letGo();
    await ended;
    expect(listed).toEqual({ dictionaries: [], damaged: [] });
    expect(await store.list()).toEqual(listed);
  });

  it("ends a held listing when it crashes", async () => {
    const store = await storeWithOne();
    store.holdLists();
    const ended = store.list();

    store.crash();

    await expect(ended).rejects.toMatchObject({ reason: "crashed" });
  }, 1000);

  it("crashes during every search in the dictionaries it was told to", async () => {
    const store = await storeWithOne();
    store.crashAt("b");
    expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
    store.crashAt("a");
    const ended = findIn(store, "a", "primary", "ab");

    await expect(ended).rejects.toMatchObject({ reason: "crashed" });
    await store.open();
    const again = findIn(store, "a", "primary", "ab");
    await expect(again).rejects.toMatchObject({ reason: "crashed" });
  }, 1000);

  it("ends a held search when it crashes", async () => {
    const store = await storeWithOne();
    store.holdFinds();
    const ended = findIn(store, "a", "primary", "ab");

    store.crash();

    await expect(ended).rejects.toMatchObject({ reason: "crashed" });
  }, 1000);
});
