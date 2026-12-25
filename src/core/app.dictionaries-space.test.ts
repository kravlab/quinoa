// The free space that a pick of dictionaries needs, through the app (DICT-9,
// DICT-28).
import { describe, expect, it } from "vitest";
import type { PickedFile } from "./file-access.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { ID_1 } from "./testing/fake-id-generator.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";

/** The files of a dictionary, each of which says that it has `size` bytes. */
const filesOf = (base: string, size: number): PickedFile[] =>
  dictionaryNamed(base, base).map((file) => ({ ...file, size }));

/** The app with a failed dictionary, which gets the first id. */
async function withFailed(): Promise<AppHarness> {
  const harness = new AppHarness();
  await settled();
  await harness.importDictionaries(...filesOf("one", 100).slice(1));
  expect(harness.dictionaries).toMatchObject([{ id: ID_1, state: "failed" }]);
  return harness;
}

/** Runs the command that picks the files of that dictionary again. */
async function pickAgain(
  harness: AppHarness,
  files: readonly PickedFile[],
): Promise<void> {
  harness.fileAccess.nextPick(files);
  harness.app.commands.run({
    id: "dict.pick-again",
    args: { dictionary: ID_1 },
  });
  await settled();
}

describe("a pick without enough free space", () => {
  it("is refused as a whole, whatever else is in it (DICT-28, ERR-20)", async () => {
    const harness = new AppHarness();
    await settled();
    // 3 files of 100 and 2 of 50 are 400 bytes, of which 4 times are needed.
    harness.storageQuota.setSpace({ usage: 1000, quota: 2599 });

    await harness.importDictionaries(
      ...filesOf("one", 100),
      ...filesOf("two", 50).slice(1),
      new FakePickedFile("film.mp4", new Uint8Array(10_000)),
    );

    const refusal = {
      code: "dict.not-enough-space",
      params: { neededBytes: 1600, freeBytes: 1599 },
    };
    const ignored = {
      code: "open.files-ignored",
      params: { names: ["film.mp4"] },
    };
    expect(harness.dictionaries).toEqual([]);
    expect(harness.notices).toEqual([refusal, ignored]);
    expect(harness.logger.entries).toEqual([
      { ...ignored, level: "warning" },
      { ...refusal, level: "error" },
    ]);
  });

  it("is said to have no free space when more is used than the quota allows", async () => {
    const harness = new AppHarness();
    await settled();
    harness.storageQuota.setSpace({ usage: 2000, quota: 1500 });

    await harness.importDictionaries(...filesOf("one", 100));

    expect(harness.notices).toEqual([
      {
        code: "dict.not-enough-space",
        params: { neededBytes: 1200, freeBytes: 0 },
      },
    ]);
  });

  it("keeps the failed row that it was to replace, and its Notice (DICT-8)", async () => {
    const harness = await withFailed();
    const rows = harness.dictionaries;
    const notices = harness.notices;
    harness.storageQuota.setSpace({ usage: 0, quota: 1199 });

    await pickAgain(harness, filesOf("one", 100));

    expect(harness.dictionaries).toEqual(rows);
    expect(harness.notices).toEqual([
      {
        code: "dict.not-enough-space",
        params: { neededBytes: 1200, freeBytes: 1199 },
      },
      ...notices,
    ]);
  });
});

describe("a pick with exactly the free space it needs", () => {
  it("is imported (DICT-28)", async () => {
    const harness = new AppHarness();
    await settled();
    harness.storageQuota.setSpace({ usage: 1000, quota: 2200 });
    // The files are not read, as they are not as long as they say.
    harness.dictionaryStore.holdImports(0.5);

    await harness.importDictionaries(...filesOf("one", 100));

    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "one", state: "importing", progress: 0.5 },
    ]);
    expect(harness.notices).toEqual([]);
  });
});

describe("a pick whose free space the browser cannot tell", () => {
  it("fails as an unexpected error, and the failed row stays (ERR-14)", async () => {
    const harness = await withFailed();
    const rows = harness.dictionaries;
    const cause = new Error("no estimate");
    harness.storageQuota.failEstimate(cause);

    await pickAgain(harness, filesOf("one", 100));

    expect(harness.dictionaries).toEqual(rows);
    expect(harness.logger.entries.slice(1)).toEqual([
      { code: "app.unexpected-error", level: "error", params: {}, cause },
    ]);
    expect(harness.notices).toMatchObject([
      { code: "app.unexpected-error" },
      { code: "dict.import-failed" },
    ]);
  });
});
