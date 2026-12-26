// "Pick files again" of a damaged dictionary, through the app (DICT-20, DICT-31).
import { describe, expect, it } from "vitest";
import type { PickedFile } from "./file-access.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { clickWord } from "./testing/clicked-word.ts";
import { storedEntries } from "./testing/dictionary-entries.ts";
import {
  nextVisit,
  runSettled,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";

/** Runs the command of a row, picking `files`, and lets it go as far as it can. */
async function pickAgain(
  harness: AppHarness,
  dictionary: string,
  files: readonly PickedFile[],
): Promise<void> {
  const { dialogsShown } = harness.fileAccess;
  harness.fileAccess.nextPick(files);
  harness.app.commands.run({ id: "dict.pick-again", args: { dictionary } });
  // At once: a browser shows a dialog only during a user gesture.
  expect(harness.fileAccess.dialogsShown).toBe(dialogsShown + 1);
  await settled();
}

describe("dict.pick-again for a dictionary found damaged at the start", () => {
  /** A visit that finds "One", which is disabled before "Two", damaged. */
  async function withDamagedAtStart() {
    const { harness: first, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    await runSettled(first, {
      id: "dict.set-enabled",
      args: { dictionary: one, enabled: false },
    });
    first.dictionaryStore.damage(one);
    const harness = await nextVisit(first);
    expect(harness.dictionaries).toMatchObject([
      { id: one, state: "damaged" },
      { id: two, state: "imported" },
    ]);
    return { harness, one, two };
  }

  it("replaces it by the only dictionary of the pick, which stays disabled", async () => {
    const { harness, one, two } = await withDamagedAtStart();

    await pickAgain(harness, one, dictionaryNamed("again", "One"));

    expect(harness.dictionaries).toMatchObject([
      { name: "One", ...IMPORTED, enabled: false },
      { id: two },
    ]);
    const next = harness.dictionaries[0]!.id;
    expect(harness.dictionaryStore.ids).toEqual([two, next]);
    expect(await storedEntries(harness)).toEqual([
      { id: next, enabled: false },
      { id: two, enabled: true },
    ]);
  });

  it("stays when the import fails, until the files of that are picked again (DICT-8)", async () => {
    const { harness, one, two } = await withDamagedAtStart();
    const [damaged, other] = harness.dictionaries;
    harness.dictionaryStore.fillUp();

    await pickAgain(harness, one, dictionaryNamed("again", "One"));

    expect(harness.dictionaries).toMatchObject([
      damaged!,
      other!,
      { name: "One", state: "failed" },
    ]);
    const failed = harness.dictionaries[2]!.id;
    harness.dictionaryStore.restore();
    await pickAgain(harness, failed, dictionaryNamed("again", "One"));
    expect(harness.dictionaries).toMatchObject([
      { name: "One", ...IMPORTED, enabled: false },
      { id: two },
    ]);
    expect(harness.dictionaryStore.ids).not.toContain(one);
  });

  it("adds the dictionary last and enabled when the damaged one was removed meanwhile (DICT-32)", async () => {
    const { harness, one, two } = await withDamagedAtStart();
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await pickAgain(harness, one, dictionaryNamed("again", "One"));
    await runSettled(harness, { id: "dict.remove", args: { dictionary: one } });

    letGo();
    await settled();

    expect(harness.dictionaries).toMatchObject([
      { id: two },
      { name: "One", ...IMPORTED },
    ]);
    const next = harness.dictionaries[1]!.id;
    expect(harness.dictionaryStore.ids).toEqual([two, next]);
    expect(await storedEntries(harness)).toEqual([
      { id: two, enabled: true },
      { id: next, enabled: true },
    ]);
  });

  it("stays when the pick has several, which are all added", async () => {
    const { harness, one, two } = await withDamagedAtStart();

    await pickAgain(harness, one, [
      ...dictionaryNamed("a", "One"),
      ...dictionaryNamed("b", "Three"),
    ]);
    await settled();

    expect(harness.dictionaries).toMatchObject([
      { id: one, state: "damaged" },
      { id: two },
      { name: "One", ...IMPORTED },
      { name: "Three", ...IMPORTED },
    ]);
    expect(harness.dictionaryStore.ids).toHaveLength(4);
  });
});

describe("dict.pick-again for a dictionary that a search found damaged", () => {
  /** The app where a search has found "One", which stands before "Two", damaged. */
  async function withFoundDamaged() {
    const { harness, ids } = await withDictionaries("One", "Two");
    const [one, two] = ids as [string, string];
    harness.dictionaryStore.damage(one);
    clickWord(harness, "panic");
    await settled();
    expect(harness.dictionaries).toMatchObject([
      { id: one, state: "imported", damaged: { code: "dict.damaged" } },
      IMPORTED,
    ]);
    return { harness, one, two };
  }

  it("shows no dialog for a dictionary that is not damaged", async () => {
    const { harness, two } = await withFoundDamaged();
    const { dialogsShown } = harness.fileAccess;

    await runSettled(harness, {
      id: "dict.pick-again",
      args: { dictionary: two },
    });

    expect(harness.fileAccess.dialogsShown).toBe(dialogsShown);
    expect(harness.notices).toEqual([]);
  });

  it("adds another dictionary, and the damaged one stays", async () => {
    const { harness, one, two } = await withFoundDamaged();
    const [damaged] = harness.dictionaries;

    await pickAgain(harness, one, dictionaryNamed("three", "Three"));

    expect(harness.dictionaries).toMatchObject([
      damaged!,
      { id: two },
      { name: "Three", ...IMPORTED },
    ]);
    expect(harness.dictionaryStore.ids).toContain(one);
  });

  it("keeps its row until the import has replaced it, which is not damaged", async () => {
    const { harness, one, two } = await withFoundDamaged();
    const [damaged] = harness.dictionaries;
    const letGo = harness.dictionaryStore.holdImports(0.5);

    await pickAgain(harness, one, dictionaryNamed("again", "One"));

    expect(harness.dictionaries).toMatchObject([
      damaged!,
      { id: two },
      { name: "again", state: "importing" },
    ]);
    const next = harness.dictionaries[2]!.id;
    letGo();
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: next, name: "One", ...IMPORTED },
      { id: two, name: "Two", ...IMPORTED },
    ]);
    expect(harness.dictionaryStore.ids).toEqual([two, next]);
    expect(await storedEntries(harness)).toEqual([
      { id: next, enabled: true },
      { id: two, enabled: true },
    ]);
  });
});
