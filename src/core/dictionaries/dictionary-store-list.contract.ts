// The part of the DictionaryStore contract about asking an open store what it holds,
// in one tab and in several (STORE-23).
import { describe, expect, it } from "vitest";
import {
  findIn,
  importStarDict,
  pickedFiles,
  small,
  withKept,
  type StartStore,
  type TabsHarness,
} from "./dictionary-store-harness.contract.ts";
import { LookupFailure, type DictionaryStore } from "./dictionary-store.ts";

/**
 * Defines the tests of several tabs; `startTwo` gives the open stores of two tabs
 * per test, of which the first one owns the pool and has imported "kept".
 */
export function describeListingInTabs(
  startTwo: () => Promise<{
    readonly harness: TabsHarness;
    readonly first: DictionaryStore;
    readonly second: DictionaryStore;
  }>,
): void {
  describe("list", () => {
    it.each([
      { by: "first", askedBy: "second" },
      { by: "second", askedBy: "first" },
    ] as const)(
      "gives the $askedBy tab what the $by one has imported and removed",
      async ({ by, askedBy }) => {
        const { harness, ...tabs } = await startTwo();
        await importStarDict(tabs[by], "a", await pickedFiles(harness));
        const { dictionaries } = await tabs[askedBy].list();
        expect(dictionaries).toHaveLength(2);
        expect(dictionaries).toContainEqual(small("a"));

        await tabs[by].remove("kept");

        expect(await tabs[askedBy].list()).toEqual({
          dictionaries: [small("a")],
          damaged: [],
        });
      },
    );

    it.each(["first", "second"] as const)(
      "gives every tab nothing of an import of the %s one that runs",
      async (by) => {
        const { harness, ...tabs } = await startTwo();
        const running = new AbortController();
        const { ended } = await harness.startEndless(tabs[by], running.signal);

        const listed = [await tabs.first.list(), await tabs.second.list()];

        const kept = { dictionaries: [small("kept")], damaged: [] };
        expect(listed).toEqual([kept, kept]);
        running.abort();
        await expect(ended).rejects.toBeDefined();
      },
    );

    it("rejects after the loss of the owner until the store is opened again", async () => {
      const { harness, first, second } = await startTwo();
      const { ended } = await harness.startEndless(second);
      const lost = expect(ended).rejects.toBeDefined();
      await harness.leave(first);
      await lost;

      const failure = await second.list().catch((cause: unknown) => cause);

      expect(failure).toBeInstanceOf(LookupFailure);
      expect(failure).toMatchObject({ reason: "owner-lost" });
      await second.open();
      expect(await second.list()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
    });

    it("gives each tab the same, also one opened after a damage (DICT-20)", async () => {
      const { harness } = await startTwo();
      const store = await harness.damageForSearch("kept");
      const later = await harness.beside();

      const opened = await later.open();

      expect(opened).toEqual({ dictionaries: [small("kept")], damaged: [] });
      expect(await later.list()).toEqual(opened);
      expect(await store.list()).toEqual(opened);
    });
  });
}

/** Defines the tests of one tab; `open` gives a store per test. */
export function describeListing(open: StartStore): void {
  describe("list", () => {
    it("gives what is imported now, without what was removed", async () => {
      const { harness, store } = await withKept(open);
      expect(await store.list()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
      await importStarDict(store, "a", await pickedFiles(harness));

      await store.remove("kept");

      expect(await store.list()).toEqual({
        dictionaries: [small("a")],
        damaged: [],
      });
    });

    it("tells of the damage that the opening found, until its removal (DICT-20)", async () => {
      const { harness, store: first } = await withKept(open);
      await importStarDict(first, "hurt", await pickedFiles(harness));
      await harness.damage("hurt");
      const store = await harness.visit();
      const opened = await store.open();
      expect(opened.damaged).toHaveLength(1);

      expect(await store.list()).toEqual(opened);

      await store.remove("hurt");
      expect(await store.list()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
    });

    it("rejects after a crash until the store is opened again", async () => {
      const { harness } = await withKept(open);
      const { store, crash } = await harness.visitAndCrash();
      await crash();
      await expect(findIn(store, "kept", "primary", "ab")).rejects.toThrow();

      const failure = await store.list().catch((cause: unknown) => cause);

      expect(failure).toBeInstanceOf(LookupFailure);
      expect(failure).toMatchObject({ reason: "crashed" });
      const opened = await store.open();
      expect(await store.list()).toEqual(opened);
    });

    it("still gives a dictionary that a search has found damaged (DICT-20)", async () => {
      const { harness } = await withKept(open);
      const store = await harness.damageForSearch("kept");
      const found = findIn(store, "kept", "primary", "ab");
      await expect(found).rejects.toMatchObject({ reason: "damaged" });

      expect(await store.list()).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
    });
  });
}
