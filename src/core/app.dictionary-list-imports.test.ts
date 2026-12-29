// The imports of one tab in the dictionary settings of the others, through the app
// (DICT-33).
import { describe, expect, it, vi } from "vitest";
import {
  isStored,
  type DictionaryRow,
} from "./dictionaries/dictionary-list.ts";
import { read } from "./observable.ts";
import { settled } from "./testing/app-harness.ts";
import { rowNames, runSettled } from "./testing/managed-dictionaries.ts";
import {
  closeTab,
  inTwoTabs,
  listsOf,
  openTab,
  startTab,
} from "./testing/open-tabs.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";
import { move, remove, setEnabled } from "./testing/row-commands.ts";

/** Every progress of one import in lists told one after another, each once. */
const progressOf = (
  lists: readonly (readonly DictionaryRow[])[],
  dictionary: string,
): readonly number[] => {
  const told = lists
    .flat()
    .flatMap((row) =>
      row.id === dictionary && row.state === "importing" ? [row.progress] : [],
    );
  return told.filter((progress, at) => progress !== told[at - 1]);
};

describe("an import in one tab", () => {
  it("is listed in the other one with its name and progress, also while it waits (DICT-33)", async () => {
    const { first, second } = await inTwoTabs("One");
    first.dictionaryStore.holdImports(0.5);

    await first.importDictionaries(
      ...dictionaryNamed("two", "Two"),
      ...dictionaryNamed("three", "Three"),
    );

    expect(second.dictionaries).toMatchObject([
      { name: "One", state: "imported" },
      { name: "two", state: "importing", progress: 0.5 },
      { name: "three", state: "importing", progress: 0 },
    ]);
    expect(second.dictionaries).toEqual(first.dictionaries);
  });

  it("becomes the imported dictionary there in its place, and is in every list until then (STORE-23)", async () => {
    const { first, second } = await inTwoTabs("One");
    const letGo = first.dictionaryStore.holdImports(0.5);
    await first.importDictionaries(
      ...dictionaryNamed("two", "Two"),
      ...dictionaryNamed("three", "Three"),
    );
    const lists = listsOf(second);

    letGo();
    await settled();
    // Two imports and what follows them take more turns than one.
    await settled();

    expect(rowNames(second)).toEqual(["One", "Two", "Three"]);
    expect(second.dictionaries).toEqual(first.dictionaries);
    const ids = first.dictionaries.map(({ id }) => id);
    expect(lists.map((rows) => rows.map(({ id }) => id))).toEqual(
      lists.map(() => ids),
    );
    const progress = progressOf(lists, ids[1]!);
    expect(progress.length).toBeGreaterThan(2);
    expect(progress).toEqual(progress.toSorted((a, b) => a - b));
    expect([progress[0], progress.at(-1)]).toEqual([0.5, 1]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });

  it("is listed also in a tab that is opened meanwhile, after what is imported (DICT-33)", async () => {
    const { pool, first } = await inTwoTabs("One");
    const letGo = first.dictionaryStore.holdImports(0.5);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));

    const late = await openTab(first, pool);

    expect(late.dictionaries).toMatchObject([
      { name: "One", state: "imported" },
      { name: "two", state: "importing", progress: 0.5 },
    ]);
    letGo();
    await settled();
    expect(rowNames(late)).toEqual(["One", "Two"]);
    expect(late.dictionaries).toEqual(first.dictionaries);
  });

  it("is not told of again in the other one when a tab is opened, nor makes that read the list again (STORE-23)", async () => {
    const { pool, first, second } = await inTwoTabs("One");
    first.dictionaryStore.holdImports(0.5);
    const reads = vi.spyOn(second.dictionaryStore, "list");
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    expect(rowNames(second)).toEqual(["One", "two"]);
    const lists = listsOf(second);

    await openTab(first, pool);

    expect(lists).toHaveLength(1);
    expect(reads).not.toHaveBeenCalled();
  });
});

describe("an import of which a tab hears late, as when the browser has frozen it", () => {
  it("stays the imported dictionary that the tab lists already (STORE-23)", async () => {
    const { first, second } = await inTwoTabs("One");
    const letArrive = second.otherTabs.holdArrivals();
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    second.app.pageVisible();
    await settled();
    const lists = listsOf(second);

    // The tab hears of the import while it reads the list once more.
    const letAnswer = second.dictionaryStore.holdLists();
    second.app.pageVisible();
    await settled();
    letArrive();
    await settled();
    letAnswer();
    await settled();

    for (const rows of lists) {
      expect(rows).toMatchObject([
        { name: "One", state: "imported" },
        { name: "Two", state: "imported" },
      ]);
    }
    expect(second.dictionaries).toEqual(first.dictionaries);
  });
});

describe("the row of an import of another tab", () => {
  it("has only its Cancel: no other command of a row does anything (DICT-33)", async () => {
    const { first, second } = await inTwoTabs("One");
    first.dictionaryStore.holdImports(0.5);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const before = second.dictionaries;
    const { dialogsShown } = second.fileAccess;
    const writes = { ...second.storage.writes };
    const { id } = before[1]!;

    await setEnabled(second, id, false);
    await move(second, id, 0);
    await remove(second, id);
    for (const command of ["dict.pick-again", "dict.dismiss-failed"] as const) {
      await runSettled(second, { id: command, args: { dictionary: id } });
    }

    expect(second.dictionaries).toBe(before);
    expect(second.fileAccess.dialogsShown).toBe(dialogsShown);
    expect(second.storage.writes).toEqual(writes);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });
});

describe("an import that replaces a dictionary", () => {
  it("is listed in the other tab beside the older one, whose place the new one takes in one step (DICT-31)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const [one, two] = ids as [string, string];
    const letGo = first.dictionaryStore.holdImports(0.5);
    await first.importDictionaries(...dictionaryNamed("again", "One"));
    const { id: next } = first.dictionaries[2]!;
    const lists = listsOf(second);

    letGo();
    await settled();

    for (const rows of lists) {
      expect(rows.filter(isStored).map(({ name }) => name)).toEqual([
        "One",
        "Two",
      ]);
    }
    const steps = lists.map((rows) => rows.map(({ id }) => id));
    const during = steps.filter((step) => step.length === 3);
    expect(during.length).toBeGreaterThan(0);
    expect(during).toEqual(during.map(() => [one, two, next]));
    expect(steps.slice(during.length)).toEqual(
      steps.slice(during.length).map(() => [next, two]),
    );
    expect(second.dictionaries).toEqual(first.dictionaries);
    expect(rowNames(second)).toEqual(["One", "Two"]);
  });
});

describe("an import that starts again after the owner of the pool has gone", () => {
  it("stays one row in the other tab, whose progress never goes back (DICT-20)", async () => {
    const { pool, first: owner, second } = await inTwoTabs("One");
    const third = await openTab(owner, pool);
    second.dictionaryStore.holdImports(0.5);
    await second.importDictionaries(...dictionaryNamed("two", "Two"));
    const { id } = second.dictionaries[1]!;
    const lists = listsOf(third);
    const starts = vi.spyOn(second.dictionaryStore, "import");
    // The second try begins below what the first one has told.
    const letGo = second.dictionaryStore.holdImports(0.2);

    closeTab(owner);
    await settled();
    expect(starts).toHaveBeenCalledTimes(1);
    letGo();
    await settled();

    expect(third.dictionaries).toMatchObject([
      { name: "One", ...IMPORTED },
      { id, name: "Two", ...IMPORTED },
    ]);
    for (const rows of lists) expect(rows).toMatchObject([{}, { id }]);
    const progress = progressOf(lists, id);
    expect(progress).toEqual(progress.toSorted((a, b) => a - b));
    expect(third.logger.entries).toEqual([]);
  });
});

describe("a tab whose dictionaries are unavailable", () => {
  it("lists no import of another tab (STORE-19)", async () => {
    const { pool, first } = await inTwoTabs("One");
    first.dictionaryStore.holdImports(0.5);
    await first.importDictionaries(...dictionaryNamed("two", "Two"));
    const late = startTab(first, pool);
    late.dictionaryStore.failOpen(new Error("in use"));

    await settled();
    await first.importDictionaries(...dictionaryNamed("three", "Three"));

    expect(read(late.app.dictionaries.unavailable)).toBe(true);
    expect(late.dictionaries).toEqual([]);
    expect(rowNames(first)).toEqual(["One", "two", "three"]);
  });
});
