// Looking a clicked Word up in the imported dictionaries, through the app
// (ARCH-16, DICT-14).
import { describe, expect, it } from "vitest";
import { actionsOf } from "./code-actions.ts";
import { LookupFailure } from "./dictionaries/dictionary-store.ts";
import type { PickedFile } from "./file-access.ts";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import {
  clickWord,
  popUpOf,
  tabsOf,
  withWords,
} from "./testing/clicked-word.ts";
import { storeEntries } from "./testing/dictionary-entries.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "./testing/fake-translation-source.ts";
import { dictionaryFiles, IMPORTED } from "./testing/picked-dictionaries.ts";
import { idxRecord } from "./testing/stardict-files.ts";

/**
 * The files of a dictionary that names itself `bookname` and has the article
 * `body` for "panic"; `body` is a binary literal.
 */
const panicIn = (bookname: string, body = "Angst"): PickedFile[] =>
  dictionaryFiles(bookname, {
    ifo: { bookname },
    idx: idxRecord("panic", 0, body.length),
    dict: body,
  });

/** What each Tab of the open pop-up shows now. */
const shownIn = (harness: AppHarness) =>
  tabsOf(harness).map(({ id, name, lookup }) => ({
    id,
    name,
    lookup: read(lookup),
  }));

describe("an imported dictionary", () => {
  it("has a Tab with its articles, before the other sources (ARCH-16)", async () => {
    const other = new FakeTranslationSource({ id: "other" });
    const harness = await withWords({
      translationSourceTypes: [new FakeTranslationSourceType([other])],
    });
    await harness.importDictionaries(...panicIn("Czech", "d\xc3\xa9s"));

    clickWord(harness, "panic");
    await settled();

    const article = {
      headword: "panic",
      contents: [{ contentType: "m", body: "dés" }],
    };
    expect(shownIn(harness)).toMatchObject([
      { name: "Czech", lookup: { kind: "found", articles: [article] } },
      { id: "other" },
    ]);
  });

  it("has its Tab at a later visit too, in the order of the Dictionary list, unless it is disabled (DICT-25)", async () => {
    const first = await withWords();
    await first.importDictionaries(
      ...panicIn("One"),
      ...panicIn("Two"),
      ...panicIn("Three"),
    );
    // Three imports take more turns than one wait has.
    await settled();
    const [one, two, three] = first.dictionaries.map(({ id }) => id);
    await storeEntries(first, [
      { id: three!, enabled: true },
      { id: two!, enabled: false },
      { id: one!, enabled: true },
    ]);
    const { storage, dictionaryStore, idGenerator } = first;

    const second = await withWords({ storage, dictionaryStore, idGenerator });
    clickWord(second, "panic");

    expect(tabsOf(second)).toMatchObject([
      { id: three, name: "Three" },
      { id: one, name: "One" },
    ]);
  });
});

/** The app of `withWords` with the dictionary "Czech", and its id. */
async function withCzech() {
  const harness = await withWords();
  await harness.importDictionaries(...panicIn("Czech"));
  return { harness, id: harness.dictionaries[0]!.id };
}

/** Clicks "panic" and gives what the only Tab shows in the end. */
async function lookUpPanic(harness: AppHarness) {
  clickWord(harness, "panic");
  await settled();
  return shownIn(harness)[0]?.lookup;
}

describe("a dictionary that cannot be read", () => {
  it("says so in its Tab and in the log, without a Notice (POP-13)", async () => {
    const { harness, id } = await withCzech();
    const cause = new LookupFailure("unreadable", "disk");
    harness.dictionaryStore.failFinds(cause);

    const lookup = await lookUpPanic(harness);

    const report = { code: "dict.not-readable", params: { dictionary: id } };
    expect(lookup).toEqual({ kind: "failed", report });
    expect(harness.logger.entries).toEqual([
      { ...report, level: "error", cause },
    ]);
    expect(harness.notices).toEqual([]);
  });
});

describe("a crash during a lookup", () => {
  it("is not seen when the repeated search succeeds, but logged (DICT-20, ERR-14)", async () => {
    const { harness } = await withCzech();
    harness.dictionaryStore.crash();

    const lookup = await lookUpPanic(harness);

    expect(lookup).toMatchObject({ kind: "found" });
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toMatchObject([
      {
        code: "app.unexpected-error",
        level: "error",
        cause: { reason: "crashed" },
      },
    ]);
  });

  it("fails that lookup when the store does not open again, but not the next one (DICT-20)", async () => {
    const { harness, id } = await withCzech();
    harness.dictionaryStore.crash();
    const cause = new Error("in use");
    harness.dictionaryStore.failOpen(cause);

    const failed = await lookUpPanic(harness);
    harness.dictionaryStore.restore();
    const next = await lookUpPanic(harness);

    const report = { code: "dict.not-readable", params: { dictionary: id } };
    expect(failed).toEqual({ kind: "failed", report });
    expect(next).toMatchObject({ kind: "found" });
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toMatchObject([
      { code: "app.unexpected-error", cause: { reason: "crashed" } },
      { ...report, cause: { reason: "crashed", cause } },
    ]);
  });

  it("fails every lookup it ended together when the store does not open again (DICT-20)", async () => {
    const { harness } = await withCzech();
    await harness.importDictionaries(...panicIn("German"));
    await harness.importDictionaries(...panicIn("Polish"));
    const { dictionaryStore } = harness;
    const opensBefore = dictionaryStore.opens;
    dictionaryStore.holdFinds();
    clickWord(harness, "panic");
    await settled();
    dictionaryStore.failOpen(new Error("in use"));

    dictionaryStore.crash();
    await settled();

    expect(shownIn(harness)).toMatchObject(
      Array.from({ length: 3 }, () => ({ lookup: { kind: "failed" } })),
    );
    // They share one try, which may take seconds.
    expect(dictionaryStore.opens).toBe(opensBefore + 1);
  });
});

describe("a cancelled lookup in a dictionary", () => {
  it("changes and reports nothing (ARCH-23)", async () => {
    const { harness } = await withCzech();
    const letGo = harness.dictionaryStore.holdFinds();
    clickWord(harness, "panic");
    const [tab] = tabsOf(harness);

    harness.app.commands.run({ id: "pop.close" });
    letGo();
    await settled();

    expect(read(tab!.lookup)).toEqual({ kind: "running" });
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("pop.retry-lookup", () => {
  it("looks the Word up again in the Tab that failed, as its action does (POP-13)", async () => {
    const { harness } = await withCzech();
    harness.dictionaryStore.failFinds(new LookupFailure("unreadable", "disk"));
    clickWord(harness, "panic");
    await settled();
    const [tab] = tabsOf(harness);
    const failed = read(tab!.lookup);
    if (failed.kind !== "failed") throw new Error("The lookup has not failed.");
    harness.dictionaryStore.restore();

    for (const call of actionsOf(failed.report)) harness.app.commands.run(call);

    expect(read(tab!.lookup)).toEqual({ kind: "running" });
    await settled();
    expect(read(tab!.lookup)).toMatchObject({ kind: "found" });
  });

  it("does nothing without a pop-up", async () => {
    const { harness, id } = await withCzech();

    harness.app.commands.run({
      id: "pop.retry-lookup",
      args: { dictionary: id },
    });
    await settled();

    expect(harness.dictionaryStore.finds).toEqual([]);
    expect(popUpOf(harness)).toBeNull();
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("a dictionary found damaged by a lookup", () => {
  it("is marked on its row and reported once, but fails in its Tab each time (DICT-20)", async () => {
    const { harness, id } = await withCzech();
    expect(harness.dictionaries).toMatchObject([{ damaged: null }]);
    harness.dictionaryStore.damage(id);
    const unreadable = {
      code: "dict.not-readable",
      params: { dictionary: id },
    };
    const damaged = {
      code: "dict.damaged",
      params: { dictionary: id, name: "Czech" },
    };

    const first = await lookUpPanic(harness);
    const second = await lookUpPanic(harness);

    expect(first).toEqual({ kind: "failed", report: unreadable });
    expect(second).toEqual(first);
    expect(harness.dictionaries).toEqual([
      { id, name: "Czech", ...IMPORTED, damaged },
    ]);
    const cause = { reason: "damaged" };
    expect(harness.logger.entries).toMatchObject([
      { ...damaged, level: "error", cause },
      { ...unreadable, cause },
      { ...unreadable, cause },
    ]);
    expect(harness.notices).toEqual([]);
  });
});
