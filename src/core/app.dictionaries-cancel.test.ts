// Cancelling the import of a dictionary, through the app (DICT-7, ARCH-23).
import { describe, expect, it, vi } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";
import { starDictFiles } from "./testing/stardict-files.ts";

const ID_1 = "00000000-0000-4000-8000-000000000001";
const ID_2 = "00000000-0000-4000-8000-000000000002";

/** Runs the command that cancels an import and lets it go as far as it can. */
async function cancel(harness: AppHarness, dictionary: string): Promise<void> {
  harness.app.commands.run({ id: "dict.cancel-import", args: { dictionary } });
  await settled();
}

/** The app with two picked dictionaries, the first held in its import. */
async function withTwoImports() {
  const harness = new AppHarness();
  await settled();
  const letGo = harness.dictionaryStore.holdImports(0.5);
  await harness.importDictionaries(
    ...dictionaryNamed("one", "One"),
    ...dictionaryNamed("two", "Two"),
  );
  return { harness, letGo };
}

/** The names that a later visit lists. */
async function namesLater({ storage, dictionaryStore }: AppHarness) {
  const later = new AppHarness({ storage, dictionaryStore });
  await settled();
  return later.dictionaries.map(({ name }) => name);
}

describe("dict.cancel-import", () => {
  it("takes away the import that runs, and the next one begins", async () => {
    const { harness, letGo } = await withTwoImports();

    await cancel(harness, ID_1);

    expect(harness.dictionaries).toEqual([
      { id: ID_2, name: "two", state: "importing", progress: 0.5 },
    ]);
    letGo();
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_2, name: "Two", state: "imported" },
    ]);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
    expect(await namesLater(harness)).toEqual(["Two"]);
  });

  it("takes away a queued import, which never starts", async () => {
    const harness = new AppHarness();
    await settled();
    const letGo = harness.dictionaryStore.holdImports(0.5);
    const queued = starDictFiles();
    await harness.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...queued,
    );
    const started = vi.spyOn(harness.dictionaryStore, "import");

    await cancel(harness, ID_2);

    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "one", state: "importing", progress: 0.5 },
    ]);
    letGo();
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "One", state: "imported" },
    ]);
    expect(started).not.toHaveBeenCalled();
    expect(queued.map(({ reads }) => reads)).toEqual([0, 0, 0]);
    expect(harness.logger.entries).toEqual([]);
    expect(await namesLater(harness)).toEqual(["One"]);
  });

  it("changes nothing for a dictionary that is not being imported", async () => {
    const harness = new AppHarness();
    await settled();
    await harness.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two").slice(1),
    );
    const before = harness.dictionaries;
    expect(before).toMatchObject([{ state: "imported" }, { state: "failed" }]);

    await cancel(harness, ID_1);
    await cancel(harness, ID_2);
    await cancel(harness, "no such id");

    expect(harness.dictionaries).toBe(before);
    expect(harness.notices).toHaveLength(1);
    expect(await namesLater(harness)).toEqual(["One"]);
  });
});
