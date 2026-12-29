// Importing a dictionary that is imported already, through the app (DICT-31).
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import { settled } from "./testing/app-harness.ts";
import { clickWord, tabsOf } from "./testing/clicked-word.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import {
  nextVisit,
  rowNames,
  runSettled,
  tabNames,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";
import {
  dictionaryFiles,
  dictionaryNamed,
} from "./testing/picked-dictionaries.ts";
import { idxRecord } from "./testing/stardict-files.ts";

/** An .idx with two entries. */
const TWO = idxRecord("ab", 0, 3) + idxRecord("ac", 0, 3);
/** One of the same size with a single entry. */
const ONE_AS_LONG = idxRecord("a".repeat(13), 0, 3);

describe("an import of a dictionary that is imported already", () => {
  it("replaces it in its place, with its Tab, its file and its entry", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    clickWord(harness, "panic");

    await harness.importDictionaries(...dictionaryNamed("again", "One"));

    expect(rowNames(harness)).toEqual(["One", "Two"]);
    const next = harness.dictionaries[0]!.id;
    expect(next).not.toBe(one);
    expect(tabNames(harness)).toEqual(["One", "Two"]);
    const [tab] = tabsOf(harness);
    expect(tab!.id).toBe(next);
    expect(read(tab!.lookup)).toEqual({ kind: "not-found" });
    expect(harness.dictionaryStore.ids).toEqual([two, next]);
    expect(await storedEntries(harness)).toEqual([
      { id: next, enabled: true },
      { id: two, enabled: true },
    ]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("takes the place and the enablement that it has when the import ends", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(...dictionaryNamed("again", "One"));
    clickWord(harness, "panic");
    await runSettled(harness, {
      id: "dict.move",
      args: { dictionary: one, place: 1 },
    });
    await runSettled(harness, {
      id: "dict.set-enabled",
      args: { dictionary: one, enabled: false },
    });

    letGo();
    await settled();

    expect(harness.dictionaries).toMatchObject([
      { id: two, enabled: true },
      { name: "One", enabled: false },
    ]);
    expect(tabNames(harness)).toEqual(["Two"]);
    const next = harness.dictionaries[1]!.id;
    expect(await storedEntries(harness)).toEqual([
      { id: two, enabled: true },
      { id: next, enabled: false },
    ]);
    expect(harness.dictionaryStore.ids).toEqual([two, next]);
  });

  it("comes last and enabled when that one is removed before the import ends (DICT-32)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    await runSettled(harness, {
      id: "dict.set-enabled",
      args: { dictionary: one, enabled: false },
    });
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(...dictionaryNamed("again", "One"));
    await runSettled(harness, { id: "dict.remove", args: { dictionary: one } });

    letGo();
    await settled();

    expect(rowNames(harness)).toEqual(["Two", "One"]);
    const next = harness.dictionaries[1]!.id;
    expect(harness.dictionaryStore.ids).toEqual([two, next]);
    expect(await storedEntries(harness)).toEqual([
      { id: two, enabled: true },
      { id: next, enabled: true },
    ]);
  });

  it("leaves it untouched when the import fails (DICT-8)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = harness.dictionaries;
    clickWord(harness, "panic");
    const tabs = tabsOf(harness);
    harness.dictionaryStore.fillUp();

    await harness.importDictionaries(...dictionaryNamed("again", "One"));

    expect(harness.dictionaries).toEqual([
      one,
      two,
      expect.objectContaining({ name: "One", state: "failed" }),
    ]);
    expect(tabsOf(harness)).toEqual(tabs);
    expect(harness.dictionaryStore.ids).toEqual(ids);
    expect(await storedEntries(harness)).toEqual(
      ids.map((id) => ({ id, enabled: true })),
    );
  });

  it("leaves it untouched when the import is cancelled (DICT-7)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const { dictionaries: before } = harness;
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(...dictionaryNamed("again", "One"));
    const { id } = harness.dictionaries[2]!;

    await runSettled(harness, {
      id: "dict.cancel-import",
      args: { dictionary: id },
    });
    letGo();
    await settled();

    expect(harness.dictionaries).toEqual(before);
    expect(harness.dictionaryStore.ids).toEqual(ids);
    expect(await storedEntries(harness)).toEqual(
      ids.map((one) => ({ id: one, enabled: true })),
    );
  });

  it("replaces an earlier import of the same pick and of one that is waiting", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [, two] = ids as [string, string];
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(
      ...dictionaryNamed("a", "One"),
      ...dictionaryNamed("b", "One"),
    );
    await harness.importDictionaries(...dictionaryNamed("c", "One"));
    const last = harness.dictionaries.at(-1)!.id;

    letGo();
    // Three imports take longer than one.
    await settled();
    await settled();

    expect(harness.dictionaries).toMatchObject([{ id: last }, { id: two }]);
    expect(harness.dictionaryStore.ids).toEqual([two, last]);
    expect(await storedEntries(harness)).toEqual([
      { id: last, enabled: true },
      { id: two, enabled: true },
    ]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("is an unexpected error when the older file cannot be deleted, which is replaced all the same (ERR-14)", async () => {
    const { harness, ids } = await withDictionaries("One", "Two");
    const cause = new Error("disk");
    harness.dictionaryStore.failRemovals(cause);

    await harness.importDictionaries(...dictionaryNamed("again", "One"));

    const report = { code: "app.unexpected-error", params: {} };
    expect(harness.notices).toEqual([report]);
    expect(harness.logger.entries).toEqual([
      { ...report, level: "error", cause },
    ]);
    expect(rowNames(harness)).toEqual(["One", "Two"]);
    expect(harness.dictionaries[0]!.id).not.toBe(ids[0]);
    // It is the later visit that finishes this.
    expect(await storedEntries(harness)).toEqual(
      ids.map((id) => ({ id, enabled: true })),
    );
  });

  it.each([
    { what: "bookname", ifo: { bookname: "Other", wordcount: "2" }, idx: TWO },
    {
      what: "wordcount",
      ifo: { bookname: "One", wordcount: "1" },
      idx: ONE_AS_LONG,
    },
    {
      what: "idxfilesize",
      ifo: { bookname: "One", wordcount: "2" },
      idx: idxRecord("ab", 0, 3) + idxRecord("abc", 0, 3),
    },
  ])("adds another one, whose $what differs", async ({ ifo, idx }) => {
    const { harness } = await withDictionaries();
    await harness.importDictionaries(
      ...dictionaryFiles("one", {
        ifo: { bookname: "One", wordcount: "2" },
        idx: TWO,
      }),
    );

    await harness.importDictionaries(...dictionaryFiles("two", { ifo, idx }));

    expect(rowNames(harness)).toEqual(["One", ifo.bookname]);
    expect(harness.dictionaryStore.ids).toHaveLength(2);
  });

  it("adds one of another format, whatever it says of itself (SEAM-6)", async () => {
    const { harness: first } = await withDictionaries("One");
    const { dictionaryStore } = first;
    const stored = await dictionaryStore.open();
    vi.spyOn(dictionaryStore, "open").mockResolvedValue({
      ...stored,
      dictionaries: stored.dictionaries.map((one) => ({
        ...one,
        format: "another",
      })),
    });
    // So that the store agrees, which compares the files themselves.
    const importFile = dictionaryStore.import.bind(dictionaryStore);
    vi.spyOn(dictionaryStore, "import").mockImplementation(async (...args) => ({
      ...(await importFile(...args)),
      otherImports: [],
    }));
    const second = await nextVisit(first);

    await second.importDictionaries(...dictionaryNamed("one", "One"));

    expect(rowNames(second)).toEqual(["One", "One"]);
  });
});
