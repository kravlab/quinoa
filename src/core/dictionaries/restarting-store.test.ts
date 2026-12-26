// What happens to the calls of a DictionaryStore that crashes (DICT-20).
import { describe, expect, it, vi } from "vitest";
import { settled } from "../testing/app-harness.ts";
import { hold } from "../testing/fake-app-storage.ts";
import { FakeDictionaryStore } from "../testing/fake-dictionary-store.ts";
import { starDictFiles } from "../testing/stardict-files.ts";
import { findIn, importStarDict } from "./dictionary-store-harness.contract.ts";
import { createRestartingStore } from "./restarting-store.ts";

/** An open store with the dictionary "kept", over a fake that can crash. */
async function withKept() {
  const fake = new FakeDictionaryStore();
  const told: unknown[] = [];
  const store = createRestartingStore({
    store: fake,
    onCrash: (cause) => told.push(cause),
  });
  await store.open();
  await importStarDict(store, "kept", starDictFiles());
  /** Searches "kept" for the word it has. */
  const find = (signal?: AbortSignal) =>
    findIn(store, "kept", "primary", "ab", signal);
  return { fake, store, told, find };
}

/** Holds every later opening until the returned function lets them go. */
function holdOpen(fake: FakeDictionaryStore): () => void {
  const { held, letGo } = hold();
  const open = fake.open.bind(fake);
  vi.spyOn(fake, "open").mockImplementation(async () => {
    await held;
    return open();
  });
  return letGo;
}

describe("a search that a crash ends", () => {
  it("is repeated once the store is open again", async () => {
    const { fake, find } = await withKept();
    fake.crash();

    expect(await find()).toHaveLength(1);

    expect(fake.opens).toBe(2);
    expect(fake.finds).toHaveLength(2);
  });

  it("shares the reopening with the others that the crash ends", async () => {
    const { fake, find } = await withKept();
    const letGo = fake.holdFinds();
    const found = Promise.all([find(), find(), find()]);
    letGo();
    fake.crash();

    expect(await found).toMatchObject([[{}], [{}], [{}]]);

    expect(fake.opens).toBe(2);
  });

  it("tells the cause of the crash once, whoever is repeated (ERR-14)", async () => {
    const { fake, told, find } = await withKept();
    const letGo = fake.holdFinds();
    const found = Promise.all([find(), find()]);
    letGo();
    fake.crash();

    await found;

    expect(told).toMatchObject([{ reason: "crashed" }]);
  });

  it("fails when it crashes again, and the next one opens the store first", async () => {
    const { fake, find } = await withKept();
    const search = fake.find.bind(fake);
    const crashing = vi.spyOn(fake, "find").mockImplementation((...args) => {
      fake.crash();
      return search(...args);
    });
    await expect(find()).rejects.toMatchObject({ reason: "crashed" });
    expect(crashing).toHaveBeenCalledTimes(2);
    expect(fake.opens).toBe(2);
    crashing.mockRestore();

    expect(await find()).toHaveLength(1);

    expect(fake.opens).toBe(3);
    // Not tried on the store that is known to have crashed.
    expect(fake.finds).toHaveLength(3);
  });

  it("fails as crashed when the store does not open again, and the next one tries that again", async () => {
    const { fake, find } = await withKept();
    fake.crash();
    const cause = new Error("in use");
    fake.failOpen(cause);
    const failure = { reason: "crashed", cause };
    await expect(find()).rejects.toMatchObject(failure);
    expect(fake.opens).toBe(2);
    await expect(find()).rejects.toMatchObject(failure);
    expect(fake.opens).toBe(3);
    fake.restore();

    expect(await find()).toHaveLength(1);
  });

  it("gives up at once when it is cancelled, which stops nobody else (ARCH-23)", async () => {
    const { fake, find } = await withKept();
    const letGo = holdOpen(fake);
    fake.crash();
    const controller = new AbortController();
    const cancelled = find(controller.signal);
    const other = find();
    await settled();
    expect(fake.finds).toHaveLength(2);
    const reason = { because: "another Word" };

    controller.abort(reason);

    await expect(cancelled).rejects.toBe(reason);
    letGo();
    expect(await other).toHaveLength(1);
    // Only the other one was repeated.
    expect(fake.finds).toHaveLength(3);
  }, 1000);

  it("opens nothing when it was cancelled before (ARCH-23)", async () => {
    const { fake, find } = await withKept();
    fake.crash();
    fake.failOpen(new Error("in use"));
    await find().catch(() => {});
    const reason = { because: "another Word" };

    await expect(find(AbortSignal.abort(reason))).rejects.toBe(reason);

    expect(fake.opens).toBe(2);
  });

  it("finds the dictionary damaged that can no longer be opened after it (DICT-20)", async () => {
    const { fake, find } = await withKept();
    fake.damage("kept");
    fake.crash();
    const failure = {
      reason: "damaged",
      cause: { message: "A fake damage." },
    };

    await expect(find()).rejects.toMatchObject(failure);

    await expect(find()).rejects.toMatchObject(failure);
    expect(fake.opens).toBe(2);
  });
});

describe("an import", () => {
  it("that a crash ends is not repeated, but the next one opens the store first", async () => {
    const { fake, store } = await withKept();
    const letGo = fake.holdImports(0.5);
    const ended = importStarDict(store, "a", starDictFiles());
    fake.crash();
    await expect(ended).rejects.toMatchObject({ reason: "crashed" });
    expect(fake.opens).toBe(1);
    letGo();

    await importStarDict(store, "b", starDictFiles());

    expect(fake.opens).toBe(2);
    expect(fake.ids).toEqual(["kept", "b"]);
  });
});

describe("a removal", () => {
  it("that a crash ends is repeated once the store is open again, and the cause of the crash is told (ERR-14)", async () => {
    const { fake, store, told } = await withKept();
    fake.crash();

    await store.remove("kept");

    expect(fake.opens).toBe(2);
    expect(fake.ids).toEqual([]);
    expect(told).toMatchObject([{ reason: "crashed" }]);
  });
});
