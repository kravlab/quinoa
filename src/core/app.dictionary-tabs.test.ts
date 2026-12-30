// The imported dictionaries while the app is open in two tabs, of which the first
// one owns the pool, through the app (DICT-2, DICT-20, POP-13).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { clickWord, tabsOf } from "./testing/clicked-word.ts";
import { expectNothingTold } from "./testing/nothing-told.contract.ts";
import { closeTab, inTwoTabs } from "./testing/open-tabs.ts";
import { withPanic } from "./testing/panic-dictionaries.ts";
import { dictionaryFiles } from "./testing/picked-dictionaries.ts";

/** Two tabs that both list the dictionary "Czech", and its id. */
async function inTwoTabsWithCzech() {
  const { first, second } = await inTwoTabs();
  await first.importDictionaries(...withPanic("Czech"));
  return { first, second, id: first.dictionaries[0]!.id };
}

/** What the only Tab of the open pop-up shows now. */
const shownIn = (harness: AppHarness) => read(tabsOf(harness)[0]!.lookup);

describe("closing the tab that owns the dictionary pool", () => {
  it("does not keep a lookup of another tab from its result (DICT-20)", async () => {
    const { first, second } = await inTwoTabsWithCzech();
    const letGo = second.dictionaryStore.holdFinds();
    clickWord(second, "panic");
    await settled();
    expect(shownIn(second)).toEqual({ kind: "running" });

    closeTab(first);
    letGo();
    await settled();

    expect(shownIn(second)).toMatchObject({ kind: "found" });
    expectNothingTold(second);
  });

  it("does not end an import of another tab, whose progress never falls (DICT-20)", async () => {
    const { first, second } = await inTwoTabsWithCzech();
    const letGo = second.dictionaryStore.holdImports(0.9);
    const shown: number[] = [];
    second.app.dictionaries.list.subscribe((rows) => {
      for (const row of rows) {
        if (row.state === "importing") shown.push(row.progress);
      }
    });
    // Three chunks, so that the second try tells lower shares than that.
    const dict = "-".repeat(2 * 1024 * 1024 + 1);
    await second.importDictionaries(...dictionaryFiles("Large", { dict }));
    expect(shown.at(-1)).toBe(0.9);

    closeTab(first);
    letGo();
    await expect
      .poll(() => second.dictionaries.map(({ state }) => state))
      .toEqual(["imported", "imported"]);

    expect(shown).toEqual(shown.toSorted((a, b) => a - b));
    expect(second.dictionaryStore.ids).toHaveLength(2);
    expectNothingTold(second);
  });
});

describe("a dictionary that another tab has removed", () => {
  it("has neither its Tab nor its row any more once a lookup has missed it, without a word (POP-13)", async () => {
    const { first, second, id } = await inTwoTabsWithCzech();
    // Frozen by the browser, the second tab hears nothing of the removal.
    second.otherTabs.holdArrivals();
    first.app.commands.run({ id: "dict.remove", args: { dictionary: id } });
    await settled();
    expect(first.dictionaryStore.ids).toEqual([]);

    expect(second.dictionaries).toMatchObject([{ id }]);

    clickWord(second, "panic");
    expect(shownIn(second)).toEqual({ kind: "running" });
    await settled();

    expect(tabsOf(second)).toEqual([]);
    expect(second.dictionaries).toEqual([]);
    expectNothingTold(second);
  });
});
