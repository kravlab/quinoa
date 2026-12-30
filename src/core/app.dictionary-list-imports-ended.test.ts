// The end of an import in the other tabs, when it is cancelled or fails or when its tab
// closes, through the app (DICT-33).
import { describe, expect, it } from "vitest";
import { isStored } from "./dictionaries/dictionary-list.ts";
import { settled } from "./testing/app-harness.ts";
import { rowNames } from "./testing/managed-dictionaries.ts";
import {
  closeTab,
  holdBetweenCommitAndCancellation,
  holdOldAnswer,
  inTwoTabs,
  listsOf,
  loseEndsOfImports,
  openTab,
  startTab,
} from "./testing/open-tabs.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";
import { cancelImport } from "./testing/row-commands.ts";

describe("cancelling an import", () => {
  it.each([
    { where: "its own", which: "runs", cancelled: 1, left: ["One", "Three"] },
    { where: "its own", which: "waits", cancelled: 2, left: ["One", "Two"] },
    { where: "the other", which: "runs", cancelled: 1, left: ["One", "Three"] },
    { where: "the other", which: "waits", cancelled: 2, left: ["One", "Two"] },
  ])(
    "that $which leaves nothing of it in both tabs, and no word of it, when done in $where (DICT-33, DICT-7)",
    async ({ where, cancelled, left }) => {
      const { first, second } = await inTwoTabs("One");
      const letGo = first.dictionaryStore.holdImports(0.5);
      await first.importDictionaries(
        ...dictionaryNamed("two", "Two"),
        ...dictionaryNamed("three", "Three"),
      );
      const { id } = second.dictionaries[cancelled]!;

      await cancelImport(where === "its own" ? first : second, id);

      for (const { dictionaries } of [first, second]) {
        expect(dictionaries).toHaveLength(2);
        expect(dictionaries).not.toContainEqual(
          expect.objectContaining({ id }),
        );
      }
      letGo();
      await settled();
      for (const tab of [first, second]) {
        expect(rowNames(tab)).toEqual(left);
        expect(tab.notices).toEqual([]);
        expect(tab.logger.entries).toEqual([]);
      }
      expect(first.dictionaryStore.ids).toHaveLength(2);
      expect(first.dictionaryStore.ids).not.toContain(id);
    },
  );
});

describe("an import that fails", () => {
  it("is not listed any more in the other tab, and its row and Notice are only in its own (DICT-33, DICT-8)", async () => {
    const { first, second } = await inTwoTabs("One");
    const letGo = first.dictionaryStore.holdImports(0.5);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    expect(rowNames(second)).toEqual(["One", "two"]);

    first.dictionaryStore.fillUp();
    letGo();
    await settled();

    expect(first.dictionaries).toMatchObject([{}, { state: "failed" }]);
    expect(first.notices).toMatchObject([{ code: "dict.import-failed" }]);
    expect(rowNames(second)).toEqual(["One"]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });

  it("is never listed in the other tab when files are missing", async () => {
    const { first, second } = await inTwoTabs("One");
    const lists = listsOf(second);

    await first.importDictionaries(...dictionaryNamed("two", "Two").slice(1));

    expect(first.dictionaries).toMatchObject([{}, { state: "failed" }]);
    expect(lists).toHaveLength(1);
  });

  it("is not listed any more either when the other tab cannot read the list again (STORE-24)", async () => {
    const { first, second } = await inTwoTabs("One");
    first.dictionaryStore.holdImports(0.5);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    second.dictionaryStore.failLists(new Error("disk"));

    await cancelImport(first, first.dictionaries[1]!.id);

    expect(rowNames(second)).toEqual(["One"]);
  });
});

describe("an import whose tab closes", () => {
  it("is not listed any more in every other tab (DICT-33)", async () => {
    const { pool, first, second } = await inTwoTabs("One");
    const third = await openTab(first, pool);
    second.dictionaryStore.holdImports(0.5);
    await second.importDictionaries(...dictionaryNamed("two", "Two"));
    for (const tab of [first, third]) {
      expect(rowNames(tab)).toEqual(["One", "two"]);
    }

    closeTab(second);
    await settled();

    for (const tab of [first, third]) {
      expect(rowNames(tab)).toEqual(["One"]);
      expect(tab.notices).toEqual([]);
      expect(tab.logger.entries).toEqual([]);
    }
  });

  it("is listed as imported when it had succeeded just before (STORE-23)", async () => {
    const { first, second } = await inTwoTabs("One");
    // The pool has it, but the tab closes before it knows.
    holdBetweenCommitAndCancellation(second);
    await second.importDictionaries(...dictionaryNamed("two", "Two"));
    const lists = listsOf(first);

    closeTab(second);
    await settled();

    expect(first.dictionaries).toMatchObject([
      { name: "One", ...IMPORTED },
      { name: "Two", ...IMPORTED },
    ]);
    for (const rows of lists) expect(rows).toHaveLength(2);
  });

  it("is listed as imported in every other tab when it still succeeds before the owner of the pool notices that (STORE-23)", async () => {
    const { pool, first, second } = await inTwoTabs("One");
    const third = await openTab(first, pool);
    loseEndsOfImports(second);
    const letGo = second.dictionaryStore.holdImports(0.5);
    await second.importDictionaries(...dictionaryNamed("two", "Two"));

    // The others hear of its page before the owner hears of its Worker.
    second.otherTabs.close();
    await settled();
    letGo();
    await settled();
    second.dictionaryStore.close();
    await settled();

    expect(first.dictionaryStore.ids).toHaveLength(2);
    for (const tab of [first, third]) {
      expect(tab.dictionaries).toMatchObject([
        { name: "One", ...IMPORTED },
        { name: "Two", ...IMPORTED },
      ]);
      expect(tab.notices).toEqual([]);
      expect(tab.logger.entries).toEqual([]);
    }
  });
});

describe("an import that is cancelled when the pool has the dictionary already", () => {
  it("is listed in the other tab until the pool has let go of it, and never as imported (DICT-33, DICT-7)", async () => {
    const { first, second } = await inTwoTabs("One");
    const letGo = holdBetweenCommitAndCancellation(first);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const { id } = second.dictionaries[1]!;
    expect(first.dictionaryStore.ids).toContain(id);
    const lists = listsOf(second);
    second.app.pageVisible();
    await settled();

    await cancelImport(first, id);
    second.app.pageVisible();
    await settled();

    expect(rowNames(first)).toEqual(["One"]);
    expect(rowNames(second)).toEqual(["One", "two"]);
    letGo();
    await settled();
    expect(rowNames(second)).toEqual(["One"]);
    expect(lists.flat().filter(isStored)).toHaveLength(lists.length);
  });

  it("is not listed as imported either in a tab that is opened then", async () => {
    const { pool, first } = await inTwoTabs("One");
    const letGo = holdBetweenCommitAndCancellation(first);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));

    const late = startTab(first, pool);
    const lists = listsOf(late);
    await settled();

    expect(late.dictionaries).toMatchObject([
      { name: "One", state: "imported" },
      { name: "two", state: "importing" },
    ]);
    expect(lists.flat().map(({ name }) => name)).not.toContain("Two");
    await cancelImport(late, late.dictionaries[1]!.id);
    letGo();
    await settled();
    expect(rowNames(late)).toEqual(["One"]);
  });

  it("is not listed as imported either by an answer of the pool that was given before that", async () => {
    const { first, second } = await inTwoTabs("One");
    const letGo = holdBetweenCommitAndCancellation(first);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const letAnswer = await holdOldAnswer(second);
    const lists = listsOf(second);
    second.app.pageVisible();
    await settled();
    await cancelImport(first, second.dictionaries[1]!.id);
    letGo();
    await settled();

    letAnswer();
    await settled();

    expect(rowNames(second)).toEqual(["One"]);
    expect(lists.flat().filter(isStored)).toHaveLength(lists.length);
  });
});
