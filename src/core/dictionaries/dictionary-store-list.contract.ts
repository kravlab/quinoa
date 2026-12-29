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
 * per test, of which the first one owns the pool and has imported "kept", and
 * `startHarness` a storage that has none yet.
 */
export function describeListingInTabs(
  startTwo: () => Promise<{
    readonly harness: TabsHarness;
    readonly first: DictionaryStore;
    readonly second: DictionaryStore;
  }>,
  startHarness: () => Promise<TabsHarness>,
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

    it.each([
      { by: "first", askedBy: "second" },
      { by: "second", askedBy: "first" },
    ] as const)(
      "gives the $askedBy tab an import of the $by one that it asks for as ended, once that has succeeded",
      async ({ by, askedBy }) => {
        const { harness, ...tabs } = await startTwo();
        const large = await pickedFiles(harness, {
          dict: "-".repeat(8 * 1024 * 1024),
        });
        let listed: ReturnType<DictionaryStore["list"]> | null = null;

        await importStarDict(tabs[by], "large", large, {
          onProgress: () => (listed ??= tabs[askedBy].list(["large"])),
        });

        const { dictionaries } = await listed!;
        expect(dictionaries.map(({ id }) => id).sort()).toEqual([
          "kept",
          "large",
        ]);
      },
    );

    it("gives nothing of an import that it is asked for as ended, once that is cancelled", async () => {
      const { harness, first, second } = await startTwo();
      const running = new AbortController();
      const { ended } = await harness.startEndless(first, running.signal);
      let listed: unknown = null;
      const listing = second
        .list(["endless"])
        .then((stored) => (listed = stored));
      // Asked for later, but answered while the import runs.
      await second.list();
      expect(listed).toBeNull();

      running.abort();

      await expect(ended).rejects.toBeDefined();
      expect(await listing).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
    });

    it("does not wait longer for an import that waits itself than until its tab has closed", async () => {
      const { harness, first, second } = await startTwo();
      const running = new AbortController();
      const endless = await harness.startEndless(first, running.signal);
      const files = await pickedFiles(harness);
      void importStarDict(second, "a", files).catch(() => {});
      // Answered after the import has got in line.
      await second.list();
      const listing = first.list(["a"]);

      await harness.leave(second);

      expect(await listing).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
      running.abort();
      await expect(endless.ended).rejects.toBeDefined();
    });

    it("rejects while it waits for the end of an import when the owner is lost", async () => {
      const { harness, first, second } = await startTwo();
      const { ended } = await harness.startEndless(second);
      const lost = expect(ended).rejects.toBeDefined();
      const listing = second.list(["endless"]).catch((cause: unknown) => cause);
      // Answered once the other one waits.
      await second.list();

      await harness.leave(first);

      expect(await listing).toMatchObject({ reason: "owner-lost" });
      await lost;
    });

    it.each(["first", "second"] as const)(
      "rejects in the %s tab while it waits for the end of an import when the store crashes",
      async (askedBy) => {
        const harness = await startHarness();
        const { store: first, crash } = await harness.visitAndCrash();
        const second = await harness.beside();
        await second.open();
        const asking = { first, second }[askedBy];
        const large = await pickedFiles(harness, {
          dict: "-".repeat(8 * 1024 * 1024),
        });
        let listing: Promise<unknown> | null = null;

        const ended = importStarDict(second, "large", large, {
          onProgress() {
            if (listing) return;
            listing = asking.list(["large"]).catch((cause: unknown) => cause);
            // Answered once the other one waits.
            void asking.list().then(crash);
          },
        });

        await expect(ended).rejects.toMatchObject({ reason: "crashed" });
        expect(await listing).toMatchObject({ reason: "crashed" });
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
