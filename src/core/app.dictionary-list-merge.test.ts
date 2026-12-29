// Changes of the Dictionary list in several tabs at the same time, through the app
// (STORE-22, STORE-24).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { clickWord } from "./testing/clicked-word.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import { runSettled } from "./testing/managed-dictionaries.ts";
import { inTwoTabs, openTab } from "./testing/open-tabs.ts";
import { move, remove, setEnabled } from "./testing/row-commands.ts";

/** The Notice of STORE-15. */
const NOT_SAVED = {
  code: "store.state-not-saved",
  params: { reason: "other" },
};

/**
 * The two tabs of `inTwoTabs`, neither of which hears of the changes of the other one
 * from now on, as when both change the list at the same time.
 */
async function inTwoDeafTabs(...names: string[]) {
  const tabs = await inTwoTabs(...names);
  tabs.first.otherTabs.holdArrivals();
  tabs.second.otherTabs.holdArrivals();
  return tabs;
}

/** Chooses another volume, which is one of the App settings. */
const changeVolume = (tab: AppHarness) =>
  runSettled(tab, { id: "play.set-volume", args: { volume: 0.4 } });

describe("a change of the Dictionary list in one of two tabs", () => {
  it("is kept beside one of the other tab that it does not know of (STORE-22)", async () => {
    const { pool, first, second, ids } = await inTwoDeafTabs("One", "Two");
    const [one, two] = ids as [string, string];

    await setEnabled(first, one, false);
    await move(second, two, 0);

    expect(await storedEntries(first)).toEqual([
      { id: two, enabled: true },
      { id: one, enabled: false },
    ]);
    expect((await openTab(first, pool)).dictionaries).toMatchObject([
      { id: two, enabled: true },
      { id: one, enabled: false },
    ]);
  });

  it("gives way to a later one of the other tab for the same dictionary (STORE-22)", async () => {
    const { pool, first, second, ids } = await inTwoDeafTabs("One");
    const [one] = ids as [string];
    await setEnabled(second, one, false);

    await setEnabled(first, one, false);
    await setEnabled(second, one, true);

    expect(await storedEntries(first)).toEqual([{ id: one, enabled: true }]);
    expect((await openTab(first, pool)).dictionaries).toMatchObject([
      { id: one, enabled: true },
    ]);
  });

  it("gives way to a later order of the other tab (STORE-22)", async () => {
    const { pool, first, second, ids } = await inTwoDeafTabs(
      "One",
      "Two",
      "Three",
    );
    const [one, two, three] = ids as [string, string, string];

    await move(first, two, 0);
    await move(second, three, 0);

    expect((await openTab(first, pool)).dictionaries).toMatchObject([
      { id: three },
      { id: one },
      { id: two },
    ]);
  });

  it("leaves the volume that the other tab has chosen (STORE-21)", async () => {
    const { pool, first, second, ids } = await inTwoDeafTabs("One");
    await changeVolume(second);

    await setEnabled(first, ids[0]!, false);

    const later = await openTab(first, pool);
    expect(read(later.app.player.sound).volume).toBe(0.4);
    expect(later.dictionaries).toMatchObject([{ enabled: false }]);
  });
});

describe("a dictionary that one of two tabs has removed", () => {
  it.each([
    {
      name: "disables it",
      change: (tab: AppHarness, gone: string) => setEnabled(tab, gone, false),
    },
    {
      name: "moves it",
      change: (tab: AppHarness, gone: string) => move(tab, gone, 1),
    },
    { name: "changes the volume", change: changeVolume },
  ])(
    "does not come back when the other one $name (STORE-22)",
    async ({ change }) => {
      const { pool, first, second, ids } = await inTwoDeafTabs("One", "Two");
      const [one, two] = ids as [string, string];
      await remove(first, one);

      await change(second, one);

      expect(await storedEntries(second)).toEqual([{ id: two, enabled: true }]);
      expect((await openTab(second, pool)).dictionaries).toMatchObject([
        { id: two },
      ]);
    },
  );

  it("does not come back when the other one marks it as damaged (STORE-22)", async () => {
    const { first, second, ids } = await inTwoDeafTabs("One", "Two");
    const [one, two] = ids as [string, string];
    second.dictionaryStore.damage(one);
    // So that the mark is written after the removal, with the next change.
    second.storage.failWrites(new Error("disk"));
    clickWord(second, "panic");
    await settled();
    second.storage.restore();
    await remove(first, one);

    await setEnabled(second, two, false);

    expect(await storedEntries(second)).toEqual([{ id: two, enabled: false }]);
  });
});

describe("changes of the Dictionary list while a write of it is still running", () => {
  it("are all saved, together in one more write (STORE-10)", async () => {
    const { first, ids } = await inTwoDeafTabs("One", "Two", "Three");
    const [one, two, three] = ids as [string, string, string];
    const { storage } = first;
    const before = storage.writes.dictionaryList;
    const letGo = storage.holdWrites();

    await setEnabled(first, one, false);
    await setEnabled(first, two, false);
    await move(first, three, 0);
    letGo();
    await settled();

    expect(await storedEntries(first)).toEqual([
      { id: three, enabled: true },
      { id: one, enabled: false },
      { id: two, enabled: false },
    ]);
    expect(storage.writes.dictionaryList).toBe(before + 2);
  });
});

describe("a change of the Dictionary list that cannot be saved", () => {
  it("holds in its own tab only, and is written with the next one, which keeps what another tab has changed (STORE-15, STORE-24)", async () => {
    const { pool, first, second, ids } = await inTwoDeafTabs("One", "Two");
    const [one, two] = ids as [string, string];
    const before = first.storage.writes.dictionaryList;
    first.storage.failWrites(new Error("disk"));

    await setEnabled(first, one, false);

    // The next change is the retry (STORE-15).
    expect(first.storage.writes.dictionaryList).toBe(before + 1);
    expect(first.notices).toEqual([NOT_SAVED]);
    expect(first.dictionaries).toMatchObject([
      { id: one, enabled: false },
      { id: two, enabled: true },
    ]);
    expect((await openTab(first, pool)).dictionaries).toMatchObject([
      { id: one, enabled: true },
      { id: two, enabled: true },
    ]);

    first.storage.restore();
    await move(second, two, 0);
    await setEnabled(first, two, false);

    expect(await storedEntries(first)).toEqual([
      { id: two, enabled: false },
      { id: one, enabled: false },
    ]);
    expect(first.notices).toEqual([]);
  });

  it("holds in its own tab when nothing can be saved in that (STORE-16, STORE-24)", async () => {
    const { pool, first, ids } = await inTwoDeafTabs("One");
    const [one] = ids as [string];
    first.storage.failReads(new Error("disk"));
    const tab = await openTab(first, pool);
    first.storage.restore();

    await setEnabled(tab, one, false);

    expect(tab.dictionaries).toMatchObject([{ id: one, enabled: false }]);
    expect(await storedEntries(first)).toEqual([{ id: one, enabled: true }]);
  });
});
