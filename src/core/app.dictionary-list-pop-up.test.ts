// The open Translation pop-up of a tab while another tab changes the Dictionary list,
// through the app (POP-27, STORE-23).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { popUpOf, tabsOf } from "./testing/clicked-word.ts";
import {
  inTwoTabsWithPopUp,
  lookUpWord,
  shownTabs,
  withPanic,
} from "./testing/panic-dictionaries.ts";
import { move, remove, setEnabled } from "./testing/row-commands.ts";

/** Expects that the tab was told of nothing, and its log neither. */
function expectNothingTold({ notices, logger }: AppHarness): void {
  expect(notices).toEqual([]);
  expect(logger.entries).toEqual([]);
}

/** The name of the Tab that is open until the user chooses one. */
const openTabOf = (tab: AppHarness) =>
  tabsOf(tab).find(({ id }) => id === read(popUpOf(tab)!.openTab))?.name;

describe("a dictionary that another tab takes away while the pop-up is open", () => {
  /** What takes the dictionary `id` away. */
  const ways = [
    { name: "removed", takeAway: remove },
    {
      name: "disabled",
      takeAway: (tab: AppHarness, id: string) => setEnabled(tab, id, false),
    },
  ];

  it.each(ways)("keeps its Tab with its article: $name", async (way) => {
    const { first, second, ids } = await inTwoTabsWithPopUp(
      "panic",
      "One",
      "Two",
    );
    const before = tabsOf(second);

    await way.takeAway(first, ids[0]!);

    expect(tabsOf(second)).toBe(before);
    expect(shownTabs(second)).toEqual(["One found", "Two found"]);
  });

  it.each(ways)("loses its Tab without a result: $name", async (way) => {
    const { first, second, ids } = await inTwoTabsWithPopUp(
      "Don't",
      "One",
      "Two",
    );
    expect(shownTabs(second)).toEqual(["One not-found", "Two not-found"]);

    await way.takeAway(first, ids[0]!);

    expect(shownTabs(second)).toEqual(["Two not-found"]);
  });

  it.each(ways)(
    "loses its Tab while that looks the Word up, without a word: $name",
    async (way) => {
      const { first, second, ids } = await inTwoTabsWithPopUp(
        "Don't",
        "One",
        "Two",
      );
      const letGo = second.dictionaryStore.holdFinds();
      await lookUpWord(second, "panic");
      expect(shownTabs(second)).toEqual(["One running", "Two running"]);
      const [gone] = tabsOf(second);

      await way.takeAway(first, ids[0]!);

      expect(shownTabs(second)).toEqual(["Two running"]);
      letGo();
      await settled();
      expect(shownTabs(second)).toEqual(["Two found"]);
      expect(read(gone!.lookup)).toEqual({ kind: "running" });
      expectNothingTold(second);
    },
  );

  it("leaves no Tab, so that the message without one shows, only once the last article has gone too (POP-12)", async () => {
    const { first, second, ids } = await inTwoTabsWithPopUp("panic", "One");

    await remove(first, ids[0]!);

    expect(second.dictionaries).toEqual([]);
    expect(shownTabs(second)).toEqual(["One found"]);

    await lookUpWord(second, "Don't");

    expect(tabsOf(second)).toEqual([]);
  });

  it("has its Tab with the article again when it is enabled again, and is not searched once more", async () => {
    const { first, second, ids } = await inTwoTabsWithPopUp(
      "panic",
      "One",
      "Two",
    );
    const before = tabsOf(second);
    const { length } = second.dictionaryStore.finds;
    await setEnabled(first, ids[0]!, false);

    await setEnabled(first, ids[0]!, true);

    expect(tabsOf(second)).toBe(before);
    expect(second.dictionaryStore.finds).toHaveLength(length);
  });
});

describe("a dictionary that another tab replaces while the pop-up is open (DICT-31)", () => {
  it("keeps its Tab with its article, and the new import gets no second one", async () => {
    const { first, second } = await inTwoTabsWithPopUp("panic", "One", "Two");
    const before = tabsOf(second);
    const { length } = second.dictionaryStore.finds;

    await first.importDictionaries(...withPanic("One"));

    expect(second.dictionaries[0]!.id).not.toBe(before[0]!.id);
    expect(tabsOf(second)).toBe(before);
    expect(second.dictionaryStore.finds).toHaveLength(length);
  });

  it("has the Tab of the new import in its place without a result", async () => {
    const { first, second } = await inTwoTabsWithPopUp("Don't", "One", "Two");
    const [old] = tabsOf(second);

    await first.importDictionaries(...withPanic("One"));
    // The import and the searches after it take more turns than one wait has.
    await settled();

    expect(shownTabs(second)).toEqual(["One not-found", "Two not-found"]);
    const { id } = tabsOf(second)[0]!;
    expect(id).not.toBe(old!.id);
    expect(id).toBe(second.dictionaries[0]!.id);
    expect(second.dictionaryStore.finds.at(-1)).toMatchObject({
      dictionary: id,
    });
  });

  it("has it there while its lookup still runs, and looks the Word up in the new import", async () => {
    const { first, second } = await inTwoTabsWithPopUp("Don't", "One", "Two");
    const letGo = second.dictionaryStore.holdFinds();
    await lookUpWord(second, "panic");
    const [old] = tabsOf(second);

    await first.importDictionaries(...withPanic("One"));

    expect(shownTabs(second)).toEqual(["One running", "Two running"]);
    letGo();
    await settled();
    expect(shownTabs(second)).toEqual(["One found", "Two found"]);
    expect(tabsOf(second)[0]!.id).toBe(second.dictionaries[0]!.id);
    expect(read(old!.lookup)).toEqual({ kind: "running" });
    expectNothingTold(second);
  });
});

describe("what another tab adds to the open pop-up", () => {
  it("is a Tab with a lookup for a dictionary that it imports or enables", async () => {
    const { first, second, ids } = await inTwoTabsWithPopUp(
      "panic",
      "One",
      "Two",
    );
    await setEnabled(first, ids[0]!, false);
    await lookUpWord(second, "panic");
    expect(shownTabs(second)).toEqual(["Two found"]);

    await first.importDictionaries(...withPanic("Three"));
    expect(shownTabs(second)).toEqual(["Two found", "Three found"]);
    await setEnabled(first, ids[0]!, true);

    expect(shownTabs(second)).toEqual([
      "One found",
      "Two found",
      "Three found",
    ]);
  });

  it("is a new order, while the open Tab with an article stays the open one, until this tab makes a change", async () => {
    const { first, second, ids } = await inTwoTabsWithPopUp(
      "panic",
      "One",
      "Two",
      "Three",
    );
    const [one, two, three] = ids as [string, string, string];
    expect(openTabOf(second)).toBe("One");

    await move(first, one, 2);

    expect(shownTabs(second)).toEqual([
      "Two found",
      "Three found",
      "One found",
    ]);
    expect(openTabOf(second)).toBe("One");

    await move(second, three, 0);

    expect(shownTabs(second)).toEqual([
      "Three found",
      "Two found",
      "One found",
    ]);
    expect(openTabOf(second)).toBe("Three");
    expect(second.dictionaries.map(({ id }) => id)).toEqual([three, two, one]);
  });
});

describe("a change of this tab in its open pop-up (POP-26)", () => {
  it("takes the Tab with an article, but not one that another tab has left", async () => {
    const { first, second, ids } = await inTwoTabsWithPopUp(
      "panic",
      "One",
      "Two",
      "Three",
    );
    await remove(first, ids[0]!);

    await setEnabled(second, ids[1]!, false);

    expect(shownTabs(second)).toEqual(["One found", "Three found"]);
  });

  it("does not take one that another tab has disabled without this one knowing it yet", async () => {
    const { first, second, ids } = await inTwoTabsWithPopUp(
      "panic",
      "One",
      "Two",
      "Three",
    );
    second.otherTabs.holdArrivals();
    await setEnabled(first, ids[0]!, false);

    // Its write brings back what the other tab has changed.
    await setEnabled(second, ids[1]!, false);

    expect(second.dictionaries).toMatchObject([
      { enabled: false },
      { enabled: false },
      { enabled: true },
    ]);
    expect(shownTabs(second)).toEqual(["One found", "Three found"]);
  });

  it("replaces a Tab with an article by that of its own new import", async () => {
    const { second } = await inTwoTabsWithPopUp("panic", "One", "Two");
    const [old] = tabsOf(second);

    await second.importDictionaries(...withPanic("One"));

    expect(shownTabs(second)).toEqual(["One found", "Two found"]);
    expect(tabsOf(second)[0]!.id).toBe(second.dictionaries[0]!.id);
    expect(tabsOf(second)[0]!.id).not.toBe(old!.id);
  });
});
