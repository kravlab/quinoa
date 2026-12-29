// A lookup in a dictionary that the store does not hold any more, as another tab has
// removed or replaced it, through the app (POP-13, STORE-23).
import { describe, expect, it } from "vitest";
import { LookupFailure } from "./dictionaries/dictionary-store.ts";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { tabsOf } from "./testing/clicked-word.ts";
import {
  inTwoTabsWithPopUp,
  lookUpWord,
  shownTabs,
  withPanic,
} from "./testing/panic-dictionaries.ts";
import { IMPORTED } from "./testing/picked-dictionaries.ts";
import { remove } from "./testing/row-commands.ts";

/** Looks the Word up again in the first Tab, as its "Retry" does. */
async function retryFirst(tab: AppHarness): Promise<void> {
  tab.app.commands.run({
    id: "pop.retry-lookup",
    args: { dictionary: tabsOf(tab)[0]!.id },
  });
  await settled();
}

/** Two tabs with "One" and "Two", of which the second hears nothing of the first. */
async function withDeafTab() {
  const tabs = await inTwoTabsWithPopUp("Don't", "One", "Two");
  tabs.second.otherTabs.holdArrivals();
  return tabs;
}

/** What the log says when a lookup could not read this dictionary. */
const unreadable = (dictionary: string) => ({
  code: "dict.not-readable",
  params: { dictionary },
});

describe("a lookup in a dictionary that another tab has just removed", () => {
  it("takes the Tab and the row away instead of failing", async () => {
    const { first, second, ids } = await withDeafTab();
    await remove(first, ids[0]!);

    await lookUpWord(second, "panic");

    expect(shownTabs(second)).toEqual(["Two found"]);
    expect(second.dictionaries).toMatchObject([{ id: ids[1], ...IMPORTED }]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });
});

describe("a lookup in a dictionary that another tab has just replaced", () => {
  it("goes on in the new import, whose Tab and row are in its place", async () => {
    const { first, second, ids } = await withDeafTab();
    await first.importDictionaries(...withPanic("One"));

    await lookUpWord(second, "panic");

    expect(shownTabs(second)).toEqual(["One found", "Two found"]);
    const next = tabsOf(second)[0]!.id;
    expect(next).not.toBe(ids[0]);
    expect(second.dictionaries).toMatchObject([
      { id: next, ...IMPORTED },
      { id: ids[1], ...IMPORTED },
    ]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });
});

describe("a Retry in a dictionary that another tab has just taken away", () => {
  it.each([
    {
      name: "removed",
      takeAway: (tab: AppHarness, id: string) => remove(tab, id),
      left: ["Two failed"],
    },
    {
      name: "replaced",
      takeAway: (tab: AppHarness) =>
        tab.importDictionaries(...withPanic("One")),
      left: ["One found", "Two failed"],
    },
  ])("ends as a first lookup does: $name", async ({ takeAway, left }) => {
    const { first, second, ids } = await withDeafTab();
    second.dictionaryStore.failFinds(new LookupFailure("unreadable", "disk"));
    await lookUpWord(second, "panic");
    expect(shownTabs(second)).toEqual(["One failed", "Two failed"]);
    second.dictionaryStore.restore();
    const { length } = second.logger.entries;
    await takeAway(first, ids[0]!);

    await retryFirst(second);

    expect(shownTabs(second)).toEqual(left);
    expect(second.logger.entries).toHaveLength(length);
  });
});

describe("a lookup in a dictionary that is missing although it is listed", () => {
  it("is made once more", async () => {
    const { second } = await withDeafTab();
    const { dictionaryStore } = second;
    dictionaryStore.failFinds(new LookupFailure("missing", "for a moment"));
    const letGo = dictionaryStore.holdLists();
    await lookUpWord(second, "panic");
    expect(shownTabs(second)).toEqual(["One running", "Two running"]);
    dictionaryStore.restore();

    letGo();
    await settled();

    expect(shownTabs(second)).toEqual(["One found", "Two found"]);
    expect(second.logger.entries).toEqual([]);
  });

  it("fails when it is missing again, also after each Retry, but leaves the row as it is", async () => {
    const { second, ids } = await withDeafTab();
    const { dictionaryStore } = second;
    const cause = new LookupFailure("missing", "for good");
    dictionaryStore.failFinds(cause);
    const { length } = dictionaryStore.finds;

    await lookUpWord(second, "panic");

    expect(shownTabs(second)).toEqual(["One failed", "Two failed"]);
    // Two searches in each of the two dictionaries.
    expect(dictionaryStore.finds).toHaveLength(length + 4);
    await retryFirst(second);
    expect(shownTabs(second)).toEqual(["One failed", "Two failed"]);
    expect(dictionaryStore.finds).toHaveLength(length + 6);
    expect(second.dictionaries).toMatchObject([
      { id: ids[0], ...IMPORTED },
      { id: ids[1], ...IMPORTED },
    ]);
    expect(second.logger.entries).toMatchObject([
      { ...unreadable(ids[0]!), cause },
      { ...unreadable(ids[1]!), cause },
      { ...unreadable(ids[0]!), cause },
    ]);
    expect(second.notices).toEqual([]);
  });

  it("fails without another search when the list cannot be read again (STORE-24)", async () => {
    const { first, second, ids } = await withDeafTab();
    await remove(first, ids[0]!);
    const { dictionaryStore } = second;
    dictionaryStore.failLists(new Error("disk"));

    await lookUpWord(second, "panic");

    expect(shownTabs(second)).toEqual(["One failed", "Two found"]);
    const searches = dictionaryStore.finds.filter(
      ({ dictionary, key }) => dictionary === ids[0] && key === "panic",
    );
    expect(searches).toHaveLength(1);
    expect(second.dictionaries).toMatchObject([
      { id: ids[0], ...IMPORTED },
      { id: ids[1], ...IMPORTED },
    ]);
  });

  it("is cancelled without a word while the list is read again (ARCH-23)", async () => {
    const { first, second, ids } = await withDeafTab();
    await remove(first, ids[0]!);
    const { dictionaryStore } = second;
    const letGo = dictionaryStore.holdLists();
    await lookUpWord(second, "panic");
    const [tab] = tabsOf(second);
    const { length } = dictionaryStore.finds;

    second.app.commands.run({ id: "pop.close" });
    letGo();
    await settled();

    expect(read(tab!.lookup)).toEqual({ kind: "running" });
    expect(dictionaryStore.finds).toHaveLength(length);
    expect(second.logger.entries).toEqual([]);
  });
});
