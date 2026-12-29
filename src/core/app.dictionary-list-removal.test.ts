// A removal that takes long or fails, in its own tab and in the others, through the
// app (DICT-32).
import { describe, expect, it } from "vitest";
import { settled } from "./testing/app-harness.ts";
import { lookUp } from "./testing/clicked-word.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import { rowNames, tabNames } from "./testing/managed-dictionaries.ts";
import { holdRemovals, inTwoTabs, listsOf } from "./testing/open-tabs.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";
import { move, remove, setEnabled } from "./testing/row-commands.ts";

describe("a removal that is still running", () => {
  it("has taken the row away in its own tab only, also after that has read the list again", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const letGo = holdRemovals(first);

    await remove(first, ids[0]!);
    for (const { app } of [first, second]) app.pageVisible();
    await settled();

    expect(rowNames(first)).toEqual(["Two"]);
    expect(rowNames(second)).toEqual(["One", "Two"]);
    letGo();
    await settled();
    expect(rowNames(first)).toEqual(["Two"]);
    expect(rowNames(second)).toEqual(["Two"]);
  });
});

describe("a removal that fails", () => {
  it("has the row back in its place among the imports, with its Tab, while the other tab never saw it go", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two", "Three");
    await first.importDictionaries(
      ...dictionaryNamed("failed", "Failed").slice(1),
    );
    await first.importDictionaries(...dictionaryNamed("four", "Four"));
    await setEnabled(first, ids[1]!, false);
    // In front of the failed one, which only this tab has.
    const four = first.dictionaries[4]!.id;
    await move(first, four, 1);
    const { dictionaries: before } = first;
    expect(rowNames(first)).toEqual(["One", "Four", "Two", "failed", "Three"]);
    const lists = listsOf(second);
    first.dictionaryStore.failRemovals(new Error("disk"));

    for (const { id } of before) await remove(first, id);

    expect(first.dictionaries).toEqual(before);
    await lookUp(first);
    expect(tabNames(first)).toEqual(["One", "Four", "Three"]);
    expect(lists).toHaveLength(1);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });

  it("has the row back in the place that another tab has given it meanwhile", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const [one, two] = ids as [string, string];
    const letGo = holdRemovals(first);
    await remove(first, one);
    await move(second, one, 1);
    await setEnabled(second, one, false);
    first.dictionaryStore.failRemovals(new Error("disk"));

    letGo();
    await settled();

    const rows = [
      { id: two, enabled: true },
      { id: one, enabled: false },
    ];
    expect(first.dictionaries).toMatchObject(rows);
    expect(await storedEntries(first)).toEqual(rows);
  });
});
