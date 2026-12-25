// Imports of dictionaries that fail, and what the user can do about them, through
// the app (DICT-8, DICT-26, ERR-6).
import { describe, expect, it } from "vitest";
import { ImportFailure } from "./dictionaries/dictionary-importer.ts";
import type { PickedFile } from "./file-access.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { ID_1, ID_2, ID_3 } from "./testing/fake-id-generator.ts";
import {
  dictionaryFiles,
  dictionaryNamed,
} from "./testing/picked-dictionaries.ts";
import { namedFile } from "./testing/video-file.ts";

describe("an import that fails", () => {
  it("is refused with a row, a Notice and a log entry when a file is missing (DICT-26)", async () => {
    const harness = new AppHarness();
    await settled();
    const [ifo, idx] = dictionaryNamed("cs-en", "Czech");

    await harness.importDictionaries(ifo!, idx!);

    const failure = {
      code: "dict.import-failed",
      params: { dictionary: ID_1, name: "cs-en", reason: "incomplete" },
    };
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "cs-en", state: "failed", failure },
    ]);
    expect(harness.notices).toEqual([failure]);
    expect(harness.logger.entries).toEqual([
      { ...failure, level: "error", cause: undefined },
    ]);
  });

  it.each([
    {
      reason: "damaged",
      name: "Small",
      files: dictionaryFiles("cs-en", { ifo: { wordcount: "2" } }),
    },
    {
      reason: "unsupported-version",
      name: "cs-en",
      files: dictionaryFiles("cs-en", { ifo: { version: "2.4.3" } }),
    },
    {
      reason: "unreadable",
      name: "cs-en",
      files: dictionaryFiles("cs-en").map((file) => ({
        ...file,
        read: () => Promise.reject(new Error("gone")),
      })),
    },
    {
      reason: "storage-full",
      name: "Small",
      files: dictionaryFiles("cs-en"),
      full: true,
    },
  ])(
    "shows, tells and logs that it is $reason, naming $name (DICT-8, ERR-16)",
    async ({ reason, name, files, full }) => {
      const harness = new AppHarness();
      await settled();
      if (full) harness.dictionaryStore.fillUp();

      await harness.importDictionaries(...files);

      const failure = {
        code: "dict.import-failed",
        params: { dictionary: ID_1, name, reason },
      };
      expect(harness.dictionaries).toEqual([
        { id: ID_1, name, state: "failed", failure },
      ]);
      expect(harness.notices).toEqual([failure]);
      expect(harness.logger.entries).toEqual([
        { ...failure, level: "error", cause: expect.any(ImportFailure) },
      ]);
    },
  );

  it("does not stop the others of the pick (DICT-8)", async () => {
    const harness = new AppHarness();
    await settled();

    await harness.importDictionaries(
      ...dictionaryNamed("one", "One").slice(1),
      ...dictionaryFiles("two", { ifo: { wordcount: "2" } }),
      ...dictionaryNamed("three", "Three"),
    );

    expect(harness.dictionaries).toMatchObject([
      { name: "one", state: "failed" },
      { name: "Small", state: "failed" },
      { name: "Three", state: "imported" },
    ]);
    expect(harness.notices).toMatchObject([
      { params: { name: "Small", reason: "damaged" } },
      { params: { name: "one", reason: "incomplete" } },
    ]);
  });

  it("goes for a bug as an unexpected error, and the next import runs (ERR-14)", async () => {
    const harness = new AppHarness();
    await settled();
    const cause = new TypeError("a bug");
    const letGo = harness.dictionaryStore.holdImports(0.5);
    await harness.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two"),
    );
    harness.dictionaryStore.failImports(cause);
    letGo();
    // Held again, so that the second one is there to be let through.
    const letSecondGo = harness.dictionaryStore.holdImports(0.5);
    await settled();

    expect(harness.dictionaries).toEqual([
      { id: ID_2, name: "two", state: "importing", progress: 0.5 },
    ]);
    const report = { code: "app.unexpected-error", params: {} };
    expect(harness.notices).toEqual([report]);
    expect(harness.logger.entries).toEqual([
      { ...report, level: "error", cause },
    ]);

    harness.dictionaryStore.restore();
    letSecondGo();
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_2, name: "Two", state: "imported" },
    ]);
  });
});

/** The app with the failed dictionaries "one" and "two". */
async function withTwoFailed(): Promise<AppHarness> {
  const harness = new AppHarness();
  await settled();
  await harness.importDictionaries(
    ...dictionaryNamed("one", "One").slice(1),
    ...dictionaryNamed("two", "Two").slice(1),
  );
  return harness;
}

describe("dict.dismiss-failed", () => {
  it("removes the failed row and its Notice, and no other (ERR-6)", async () => {
    const harness = await withTwoFailed();

    harness.app.commands.run({
      id: "dict.dismiss-failed",
      args: { dictionary: ID_1 },
    });

    expect(harness.dictionaries).toMatchObject([{ id: ID_2, state: "failed" }]);
    expect(harness.notices).toMatchObject([{ params: { dictionary: ID_2 } }]);
  });

  it("changes nothing for a dictionary that has not failed", async () => {
    const harness = new AppHarness();
    await settled();
    await harness.importDictionaries(...dictionaryNamed("one", "One"));

    harness.app.commands.run({
      id: "dict.dismiss-failed",
      args: { dictionary: ID_1 },
    });

    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "One", state: "imported" },
    ]);
  });
});

/** Runs the command that picks the files of a failed dictionary again. */
async function pickAgain(
  harness: AppHarness,
  dictionary: string,
  files: readonly PickedFile[],
): Promise<void> {
  harness.fileAccess.nextPick(files);
  harness.app.commands.run({ id: "dict.pick-again", args: { dictionary } });
  await settled();
}

describe("dict.pick-again", () => {
  it("imports the new pick in place of the failed row and its Notice", async () => {
    const harness = await withTwoFailed();

    await pickAgain(harness, ID_1, dictionaryNamed("one", "One"));

    expect(harness.dictionaries).toMatchObject([
      { id: ID_2, state: "failed" },
      { id: ID_3, name: "One", state: "imported" },
    ]);
    expect(harness.notices).toMatchObject([{ params: { dictionary: ID_2 } }]);
  });

  it.each([
    { pick: "nothing", files: [] },
    { pick: "only ignored files", files: [namedFile("film.mp4")] },
  ])("keeps the failed row and its Notice for $pick", async ({ files }) => {
    const harness = await withTwoFailed();
    const rows = harness.dictionaries;
    const notices = harness.notices;

    await pickAgain(harness, ID_1, files);

    expect(harness.dictionaries).toEqual(rows);
    expect(harness.notices).toEqual(expect.arrayContaining(notices));
  });

  it("shows no dialog for a dictionary that has not failed", async () => {
    const harness = new AppHarness();
    await settled();
    await harness.importDictionaries(...dictionaryNamed("one", "One"));

    await pickAgain(harness, ID_1, dictionaryNamed("two", "Two"));

    expect(harness.fileAccess.dialogsShown).toBe(1);
    expect(harness.dictionaries).toMatchObject([{ name: "One" }]);
  });
});
