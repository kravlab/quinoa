// The part of the DictionaryStore contract about a crash of what does the work, and
// about opening the store again after it.
import { describe, expect, it, vi } from "vitest";
import { idxRecord } from "../testing/stardict-files.ts";
import {
  findIn,
  importStarDict,
  pickedFiles,
  small,
  type StartHarness,
} from "./dictionary-store-harness.contract.ts";
import { LookupFailure } from "./dictionary-store.ts";

/** Defines these tests; `start` gives a storage per test. */
export function describeCrashes(start: StartHarness): void {
  describe("a crash", () => {
    /** An open store that has "kept", with the function that crashes it. */
    async function withKept(onCrash?: (cause: unknown) => void) {
      const harness = await start();
      const { store, crash } = await harness.visitAndCrash(onCrash);
      await importStarDict(store, "kept", await pickedFiles(harness));
      return { harness, store, crash };
    }

    /** Expects that `ended` rejects as a crash does. */
    async function expectCrashed(ended: Promise<unknown>) {
      const failure = await ended.catch((cause: unknown) => cause);
      expect(failure).toBeInstanceOf(LookupFailure);
      expect(failure).toMatchObject({ reason: "crashed" });
    }

    it("rejects every call until the store is opened again", async () => {
      const { harness, store, crash } = await withKept();
      await crash();

      await expectCrashed(findIn(store, "kept", "primary", "ab"));

      await expectCrashed(findIn(store, "kept", "primary", "ab"));
      await expectCrashed(store.remove("kept"));
      const files = await pickedFiles(harness);
      await expectCrashed(importStarDict(store, "a", files));
      expect(await store.open()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
      expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
    });

    it("is told to `open`'s callback once, also when only a cancelled search meets it", async () => {
      const told: unknown[] = [];
      const { store, crash } = await withKept((cause) => told.push(cause));
      await findIn(store, "kept", "primary", "ab");
      expect(told).toEqual([]);
      await crash();
      const controller = new AbortController();

      const found = findIn(store, "kept", "primary", "ab", controller.signal);
      controller.abort({ because: "cancelled" });

      await expect(found).rejects.toBeDefined();
      await vi.waitFor(() => expect(told).toHaveLength(1));
      await expectCrashed(findIn(store, "kept", "primary", "ab"));
      expect(told).toMatchObject([
        { name: "LookupFailure", reason: "crashed" },
      ]);
    });

    it("is told to that callback before a call rejects with it", async () => {
      const order: string[] = [];
      const { store, crash } = await withKept(() => order.push("told"));
      await crash();

      await findIn(store, "kept", "primary", "ab").catch(() =>
        order.push("rejected"),
      );

      expect(order).toEqual(["told", "rejected"]);
    });

    it("is not told when the store is closed, nor when `open` rejects", async () => {
      const told = vi.fn();
      const { harness } = await withKept(told);
      const next = await harness.visit();
      const release = await harness.makeUnavailable();

      await expect(next.open(told)).rejects.toThrow();

      await release();
      expect(told).not.toHaveBeenCalled();
    });

    it("rejects a cancelled call with the reason all the same (ARCH-23)", async () => {
      const { harness, store, crash } = await withKept();
      const files = await pickedFiles(harness);
      await crash();
      await expectCrashed(findIn(store, "kept", "primary", "ab"));
      const controller = new AbortController();
      const reason = { because: "cancelled" };
      controller.abort(reason);
      const { signal } = controller;

      const found = findIn(store, "kept", "primary", "ab", signal);
      await expect(found).rejects.toBe(reason);
      const imported = importStarDict(store, "a", files, { signal });
      await expect(imported).rejects.toBe(reason);
    });

    // A store may wait some seconds for the storage before it gives up.
    it("still rejects every call when the store cannot be opened again", async () => {
      const { harness, store, crash } = await withKept();
      await crash();
      await expectCrashed(findIn(store, "kept", "primary", "ab"));
      const release = await harness.makeUnavailable();

      await expect(store.open()).rejects.toThrow();

      await expectCrashed(findIn(store, "kept", "primary", "ab"));
      await release();
      expect(await store.open()).toMatchObject({ dictionaries: [{}] });
      expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
    }, 15_000);

    it("ends an import, of which nothing is left once it is opened again", async () => {
      const { harness, store, crash } = await withKept();
      const size = 8 * 1024 * 1024;
      const files = await pickedFiles(harness, {
        idx: idxRecord("ab", 0, size),
        dict: "-".repeat(size),
      });
      let crashed: Promise<void> | null = null;

      const ended = importStarDict(store, "a", files, {
        onProgress: () => (crashed ??= crash()),
      });

      await expectCrashed(ended);
      await crashed;
      expect(await store.open()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
    });
  });
}
