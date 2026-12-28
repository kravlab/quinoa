// The imported dictionaries while the app is open in two tabs, of which the first
// one owns the pool, through the app (DICT-2, DICT-20, POP-13).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { clickWord, tabsOf, withWords } from "./testing/clicked-word.ts";
import { FakeDictionaryPool } from "./testing/fake-dictionary-pool.ts";
import { FakeDictionaryStore } from "./testing/fake-dictionary-store.ts";
import { FakeIdGenerator } from "./testing/fake-id-generator.ts";
import { dictionaryFiles } from "./testing/picked-dictionaries.ts";
import { idxRecord } from "./testing/stardict-files.ts";

/** The files of a dictionary with the article "Angst" for "panic". */
const czech = dictionaryFiles("Czech", {
  ifo: { bookname: "Czech" },
  idx: idxRecord("panic", 0, 5),
  dict: "Angst",
});

/** Two tabs that both list the dictionary "Czech", and its id. */
async function inTwoTabs() {
  const pool = new FakeDictionaryPool();
  const idGenerator = new FakeIdGenerator();
  const first = new AppHarness({
    dictionaryStore: new FakeDictionaryStore(pool),
    idGenerator,
  });
  await first.importDictionaries(...czech);
  const second = await withWords({
    dictionaryStore: new FakeDictionaryStore(pool),
    idGenerator,
  });
  return { first, second, id: second.dictionaries[0]!.id };
}

/** What the only Tab of the open pop-up shows now. */
const shownIn = (harness: AppHarness) => read(tabsOf(harness)[0]!.lookup);

/** Expects that the user was told nothing, and the log neither. */
function expectNothingTold({ notices, logger }: AppHarness): void {
  expect(notices).toEqual([]);
  expect(logger.entries).toEqual([]);
}

describe("closing the tab that owns the dictionary pool", () => {
  it("does not keep a lookup of another tab from its result (DICT-20)", async () => {
    const { first, second } = await inTwoTabs();
    const letGo = second.dictionaryStore.holdFinds();
    clickWord(second, "panic");
    await settled();
    expect(shownIn(second)).toEqual({ kind: "running" });

    first.dictionaryStore.close();
    letGo();
    await settled();

    expect(shownIn(second)).toMatchObject({ kind: "found" });
    expectNothingTold(second);
  });

  it("does not end an import of another tab, whose progress never falls (DICT-20)", async () => {
    const { first, second } = await inTwoTabs();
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

    first.dictionaryStore.close();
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
  it("cannot be read in its Tab, but is not marked damaged (POP-13)", async () => {
    const { first, second, id } = await inTwoTabs();
    first.app.commands.run({ id: "dict.remove", args: { dictionary: id } });
    await settled();
    expect(first.dictionaryStore.ids).toEqual([]);

    clickWord(second, "panic");
    await settled();

    const report = { code: "dict.not-readable", params: { dictionary: id } };
    expect(shownIn(second)).toEqual({ kind: "failed", report });
    expect(second.dictionaries).toMatchObject([
      { id, state: "imported", damaged: null },
    ]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toMatchObject([
      { ...report, cause: { reason: "missing" } },
    ]);
  });
});
