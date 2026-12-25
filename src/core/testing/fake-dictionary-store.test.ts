import { describe, expect, it } from "vitest";
import { describeDictionaryStoreContract } from "../dictionaries/dictionary-store.contract.ts";
import { FakeDictionaryStore } from "./fake-dictionary-store.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { starDictFiles } from "./stardict-files.ts";

describeDictionaryStoreContract("FakeDictionaryStore", () => {
  const store = new FakeDictionaryStore();
  return Promise.resolve({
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
    dispose() {},
  });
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
    expect(await store.open()).toEqual([]);

    store.restore();
    await startImport(store).ended;
    expect(await store.open()).toHaveLength(1);
  });

  it("holds an import at a progress until it is let go", async () => {
    const store = new FakeDictionaryStore();
    const letGo = store.holdImports(0.99);

    const { told, ended } = startImport(store);
    // Far more turns than an import that is not held takes.
    for (let turn = 0; turn < 100; turn += 1) await Promise.resolve();
    expect(told).toEqual([0.99]);
    expect(await store.open()).toEqual([]);

    letGo();
    await ended;
    // The shares below, which the files really give, would fall.
    expect(told).toEqual([0.99, 1]);
    expect(await store.open()).toHaveLength(1);
  });

  it("gives up a held import when the signal fires", async () => {
    const store = new FakeDictionaryStore();
    store.holdImports(0.5);
    const { controller, ended } = startImport(store);
    const reason = new Error("cancelled");

    controller.abort(reason);

    await expect(ended).rejects.toBe(reason);
    expect(await store.open()).toEqual([]);
  }, 1000);
});
