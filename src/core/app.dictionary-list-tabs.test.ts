// The Dictionary list that stays in step in all open tabs, through the app (STORE-23).
import { describe, expect, it } from "vitest";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { lookUp } from "./testing/clicked-word.ts";
import { damagedPair } from "./testing/hunspell-picks.ts";
import { rowNames, tabNames } from "./testing/managed-dictionaries.ts";
import { inTwoTabs, openTab } from "./testing/open-tabs.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";
import { move, remove, setEnabled } from "./testing/row-commands.ts";

describe("a change of the Dictionary list in one tab", () => {
  it.each([
    {
      name: "a removal",
      change: (tab: AppHarness, [one]: string[]) => remove(tab, one!),
      left: ["Two", "Three"],
    },
    {
      name: "an import",
      change: (tab: AppHarness) =>
        tab.importDictionaries(...dictionaryNamed("four", "Four")),
      left: ["One", "Two", "Three", "Four"],
    },
    {
      name: "a new order",
      change: (tab: AppHarness, [, , three]: string[]) => move(tab, three!, 0),
      left: ["Three", "One", "Two"],
    },
  ])(
    "reaches the rows and the Tabs of every other tab, without a word there: $name (STORE-23)",
    async ({ change, left }) => {
      const { pool, first, second, ids } = await inTwoTabs(
        "One",
        "Two",
        "Three",
      );
      const third = await openTab(first, pool);

      await change(first, ids);

      expect(second.dictionaries).toEqual(first.dictionaries);
      for (const tab of [second, third]) {
        expect(rowNames(tab)).toEqual(left);
        await lookUp(tab);
        expect(tabNames(tab)).toEqual(left);
        expect(tab.notices).toEqual([]);
        expect(tab.logger.entries).toEqual([]);
      }
    },
  );

  it("disables and enables a dictionary in the other one too (DICT-25)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const [one] = ids as [string];

    await setEnabled(first, one, false);

    expect(second.dictionaries).toMatchObject([{ enabled: false }, IMPORTED]);
    await lookUp(second);
    expect(tabNames(second)).toEqual(["Two"]);

    await setEnabled(first, one, true);

    expect(second.dictionaries).toMatchObject([IMPORTED, IMPORTED]);
    await lookUp(second);
    expect(tabNames(second)).toEqual(["One", "Two"]);
  });
});

describe("a Notice about a dictionary", () => {
  it("is closed when another tab removes the dictionary (ERR-6)", async () => {
    const { first, second } = await inTwoTabs();
    await first.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...damagedPair(),
    );
    expect(first.notices).toMatchObject([{ code: "dict.hunspell-unusable" }]);
    expect(second.notices).toEqual([]);

    await remove(second, second.dictionaries[0]!.id);

    expect(first.dictionaries).toEqual([]);
    expect(first.notices).toEqual([]);
  });
});

describe("a dictionary that a lookup in one tab has found damaged", () => {
  it("is marked on its row in the other one until a replacement, and is logged by each tab that finds it, once (DICT-20)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const [one, two] = ids as [string, string];
    first.dictionaryStore.damage(one);
    const report = {
      code: "dict.damaged",
      params: { dictionary: one, name: "One" },
    };

    await lookUp(first);

    expect(second.dictionaries).toEqual([
      { id: one, name: "One", ...IMPORTED, damaged: report },
      { id: two, name: "Two", ...IMPORTED },
    ]);
    expect(second.logger.entries).toEqual([]);
    await lookUp(second);
    await lookUp(second);
    for (const { logger, notices } of [first, second]) {
      expect(
        logger.entries.filter(({ code }) => code === "dict.damaged"),
      ).toHaveLength(1);
      expect(notices).toEqual([]);
    }

    await second.importDictionaries(...dictionaryNamed("again", "One"));

    expect(first.dictionaries).toMatchObject([
      { name: "One", ...IMPORTED },
      { id: two, ...IMPORTED },
    ]);
    expect(second.dictionaries).toEqual(first.dictionaries);
  });

  it("is marked there also when it has no entry, as the tab that imported it could not save one (STORE-21)", async () => {
    const { first, second } = await inTwoTabs("One");
    first.storage.failWrites(new Error("disk"));
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    first.storage.restore();
    const two = second.dictionaries[1]!.id;
    first.dictionaryStore.damage(two);

    await lookUp(second);

    expect(first.dictionaries).toMatchObject([
      IMPORTED,
      { id: two, damaged: { code: "dict.damaged" } },
    ]);
  });
});

describe("a dictionary whose file cannot be opened any more", () => {
  it("has its row marked once the pool was opened again and read, and is logged once (DICT-20)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const [one, two] = ids as [string, string];
    first.dictionaryStore.damage(one);
    // The second tab opens the pool then (DICT-2).
    first.dictionaryStore.close();
    await settled();

    for (let times = 0; times < 2; times++) {
      second.app.pageVisible();
      await settled();
    }

    const report = {
      code: "dict.damaged",
      params: { dictionary: one, name: null },
    };
    expect(second.dictionaries).toMatchObject([
      { id: one, state: "damaged", damaged: report },
      { id: two, ...IMPORTED },
    ]);
    expect(second.logger.entries).toMatchObject([report]);
    expect(second.notices).toEqual([]);
  });
});
