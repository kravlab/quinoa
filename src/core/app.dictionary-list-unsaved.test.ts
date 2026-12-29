// A Dictionary list or a pool that a tab cannot write or read again, while other tabs
// go on, through the app (STORE-16, STORE-24).
import { describe, expect, it } from "vitest";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { rowNames } from "./testing/managed-dictionaries.ts";
import { inTwoTabs, openTab } from "./testing/open-tabs.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";
import { move, remove, setEnabled } from "./testing/row-commands.ts";

/** Imports a dictionary of this name. */
const importNamed = (tab: AppHarness, name: string) =>
  tab.importDictionaries(...dictionaryNamed(name, name));

/** The log entry of a failure that the user is not told of. */
const logged = (cause: Error) => ({
  code: "app.unexpected-error",
  level: "error",
  params: {},
  cause,
});

describe("a tab whose changes of the Dictionary list could not be saved", () => {
  it("takes over what the others change, with its own changes on top, which only it has", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two", "Three");
    const [one, two, three] = ids as [string, string, string];
    first.storage.failWrites(new Error("disk"));
    await setEnabled(first, one, false);
    first.storage.restore();
    expect(second.dictionaries).toMatchObject([IMPORTED, IMPORTED, IMPORTED]);

    await move(second, three, 0);
    await remove(second, two);

    expect(first.dictionaries).toMatchObject([
      { id: three, enabled: true },
      { id: one, enabled: false },
    ]);
    expect(second.dictionaries).toMatchObject([
      { id: three, enabled: true },
      { id: one, enabled: true },
    ]);
  });

  it("has its replacement keep the place and the enablement of the older one in a tab that then removes another dictionary (DICT-31)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two", "Three");
    const [one, two, three] = ids as [string, string, string];
    await setEnabled(first, one, false);
    second.storage.failWrites(new Error("disk"));
    await importNamed(second, "One");
    second.storage.restore();
    const next = second.dictionaries[0]!.id;

    await remove(first, two);

    expect(first.dictionaries).toMatchObject([
      { id: next, enabled: false },
      { id: three, enabled: true },
    ]);
  });

  it("has its imports and removals reach the others all the same", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    first.storage.failWrites(new Error("disk"));

    await importNamed(first, "Three");
    expect(rowNames(second)).toEqual(["One", "Two", "Three"]);
    await remove(first, ids[0]!);

    expect(rowNames(second)).toEqual(["Two", "Three"]);
    expect(second.dictionaries).toEqual(first.dictionaries);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });
});

describe("a tab in which nothing is saved", () => {
  /** Two tabs, and one more that could not read the Dictionary list at its start. */
  async function withoutSaving(...names: string[]) {
    const { pool, first, ids } = await inTwoTabs(...names);
    first.storage.failReads(new Error("unreadable"));
    const tab = await openTab(first, pool);
    first.storage.restore();
    return { first, tab, ids };
  }

  it("follows the imports, the replacements and the removals of the others (STORE-16)", async () => {
    const { first, tab, ids } = await withoutSaving("One", "Two");
    const [one, two] = ids as [string, string];
    await setEnabled(tab, one, false);

    await importNamed(first, "Three");
    await importNamed(first, "One");
    await remove(first, two);

    expect(tab.dictionaries).toMatchObject([
      { id: first.dictionaries[0]!.id, name: "One", enabled: false },
      { name: "Three", enabled: true },
    ]);
    expect(tab.logger.entries).toMatchObject([
      { code: "store.settings-not-saved" },
    ]);
  });

  it("has its own imports and removals reach the others (STORE-24)", async () => {
    const { first, tab, ids } = await withoutSaving("One", "Two");

    await importNamed(tab, "Three");
    await remove(tab, ids[0]!);

    expect(rowNames(tab)).toEqual(["Two", "Three"]);
    expect(rowNames(first)).toEqual(["Two", "Three"]);
  });
});

describe("what a tab cannot read again", () => {
  it("leaves it the entries that it has, while it follows the pool, and is only logged (STORE-24)", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    await setEnabled(first, ids[0]!, false);
    const cause = new Error("unreadable");
    first.storage.failReads(cause);

    await importNamed(first, "Three");

    expect(second.dictionaries).toMatchObject([
      { name: "One", enabled: false },
      { name: "Two", enabled: true },
      { name: "Three", enabled: true },
    ]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toContainEqual(logged(cause));
  });

  it("leaves it all as it is when it is the pool, until it can be asked", async () => {
    const { first, second, ids } = await inTwoTabs("One", "Two");
    const { dictionaries: before } = second;
    const cause = new Error("disk");
    second.dictionaryStore.failLists(cause);

    await remove(first, ids[0]!);
    await setEnabled(first, ids[1]!, false);

    expect(second.dictionaries).toBe(before);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toContainEqual(logged(cause));
    second.dictionaryStore.restore();
    second.app.pageVisible();
    await settled();
    expect(second.dictionaries).toMatchObject([{ id: ids[1], enabled: false }]);
  });
});
