// What happens to the calls of a DictionaryStore that crashes (DICT-20).
import { describe, expect, it, vi } from "vitest";
import { settled } from "../testing/app-harness.ts";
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

describe("a search that a crash ends", () => {
  it("is repeated once the store is open again", async () => {
    const { fake, find } = await withKept();
    const letGo = fake.holdFinds();
    const found = find();
    await settled();
    fake.crash();
    letGo();

    expect(await found).toHaveLength(1);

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

  it.each([[["a"]], [["a", "c"]]])(
    "is answered although the searches in %j crash the store at each try",
    async (crashing) => {
      const { fake, store, told, find } = await withKept();
      for (const id of crashing) {
        await importStarDict(store, id, starDictFiles());
      }
      fake.crashAt(...crashing);
      // The crashing ones are asked first, so they are repeated first.
      const failed = crashing.map((id) =>
        expect(findIn(store, id, "primary", "ab")).rejects.toMatchObject({
          reason: "crashed",
        }),
      );

      expect(await find()).toHaveLength(1);

      await Promise.all(failed);
      // Only the first crash: the repeated searches reject with the others.
      expect(told).toHaveLength(1);
    },
  );

  it("is repeated with no new search or import beside it", async () => {
    const { fake, store, find } = await withKept();
    const letGo = fake.holdFinds();
    const first = find();
    fake.crash();
    await settled();
    expect(fake.finds).toHaveLength(2);
    const imports = vi.spyOn(fake, "import");

    const later = find();
    const imported = importStarDict(store, "a", starDictFiles());
    await settled();

    expect(fake.finds).toHaveLength(2);
    expect(imports).not.toHaveBeenCalled();
    letGo();
    expect(await Promise.all([first, later])).toMatchObject([[{}], [{}]]);
    await imported;
    expect(fake.ids).toEqual(["kept", "a"]);
  });

  it("gives up its turn to be repeated at once when cancelled (ARCH-23)", async () => {
    const { fake, find } = await withKept();
    const letGo = fake.holdFinds();
    const controller = new AbortController();
    const first = find();
    const cancelled = find(controller.signal);
    const last = find();
    fake.crash();
    await settled();
    // The first one is being repeated, the others wait.
    expect(fake.finds).toHaveLength(4);
    const reason = { because: "another Word" };

    controller.abort(reason);

    await expect(cancelled).rejects.toBe(reason);
    await settled();
    expect(fake.finds).toHaveLength(4);
    letGo();
    expect(await Promise.all([first, last])).toMatchObject([[{}], [{}]]);
    expect(fake.finds).toHaveLength(5);
  }, 1000);

  it("tells no crash that the repeated one rejects with (ERR-14)", async () => {
    const { fake, told, find } = await withKept();
    fake.crashAt("kept");

    await expect(find()).rejects.toMatchObject({ reason: "crashed" });

    // That of the first try only.
    expect(told).toHaveLength(1);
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
    const letGo = fake.holdOpen();
    fake.crash();
    const controller = new AbortController();
    const cancelled = find(controller.signal);
    const other = find();
    await settled();
    // Neither is tried on the store that is known to have crashed.
    expect(fake.finds).toHaveLength(0);
    const reason = { because: "another Word" };

    controller.abort(reason);

    await expect(cancelled).rejects.toBe(reason);
    letGo();
    expect(await other).toHaveLength(1);
    // Only the other one was searched.
    expect(fake.finds).toHaveLength(1);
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

describe("a crash that no call waits for", () => {
  it("has the next import open the store first, and its cause is told once (ERR-14)", async () => {
    const { fake, store, told, find } = await withKept();
    fake.holdFinds();
    const controller = new AbortController();
    const cancelled = find(controller.signal);
    await settled();
    controller.abort({ because: "another Word" });
    await cancelled.catch(() => {});

    fake.crash();
    await importStarDict(store, "a", starDictFiles());

    expect(fake.opens).toBe(2);
    expect(fake.ids).toEqual(["kept", "a"]);
    expect(told).toMatchObject([{ reason: "crashed" }]);
  });
});

describe("an import", () => {
  it("that a crash ends reports it, so it is not told besides (ERR-14)", async () => {
    const { fake, store, told } = await withKept();
    fake.holdImports(0.5);
    const ended = importStarDict(store, "a", starDictFiles());
    await settled();

    fake.crash();

    await expect(ended).rejects.toMatchObject({ reason: "crashed" });
    expect(told).toEqual([]);
  });

  it("that was cancelled reports no crash, so it is told (ERR-14)", async () => {
    const { fake, store, told } = await withKept();
    fake.holdImports(0.5);
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const ended = importStarDict(store, "a", starDictFiles(), options);
    await settled();

    controller.abort();
    fake.crash();

    await expect(ended).rejects.toBe(options.signal.reason);

    expect(told).toMatchObject([{ reason: "crashed" }]);
  });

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
