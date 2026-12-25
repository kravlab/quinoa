// Importing the dictionaries of a pick, one after another, through the app
// (DICT-4, DICT-26).
import { describe, expect, it } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";
import { namedFile } from "./testing/video-file.ts";

/** The ids that the app gives, in this order. */
const ID_1 = "00000000-0000-4000-8000-000000000001";
const ID_2 = "00000000-0000-4000-8000-000000000002";

describe("dict.import", () => {
  it("lists a picked dictionary under the name it gives itself (DICT-4)", async () => {
    const harness = new AppHarness();
    await settled();

    await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));

    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
    ]);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("imports the dictionaries of a pick in its order, with their progress (DICT-7)", async () => {
    const harness = new AppHarness();
    await settled();
    const letFirstGo = harness.dictionaryStore.holdImports(0.25);

    await harness.importDictionaries(
      ...dictionaryNamed("cs-en", "Czech"),
      ...dictionaryNamed("en-cs", "English"),
    );
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "cs-en", state: "importing", progress: 0.25 },
      { id: ID_2, name: "en-cs", state: "importing", progress: 0 },
    ]);

    letFirstGo();
    const letSecondGo = harness.dictionaryStore.holdImports(0.5);
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
      { id: ID_2, name: "en-cs", state: "importing", progress: 0.5 },
    ]);

    letSecondGo();
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
      { id: ID_2, name: "English", state: "imported" },
    ]);
  });

  it("ignores the other files with a warning (DICT-26)", async () => {
    const harness = new AppHarness();
    await settled();

    await harness.importDictionaries(
      namedFile("film.mp4"),
      ...dictionaryNamed("cs-en", "Czech"),
      namedFile("notes.txt"),
    );

    expect(harness.notices).toEqual([
      {
        code: "open.files-ignored",
        params: { names: ["film.mp4", "notes.txt"] },
      },
    ]);
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
    ]);
  });

  it("warns also when no file of the pick belongs to a dictionary", async () => {
    const harness = new AppHarness();
    await settled();

    await harness.importDictionaries(namedFile("film.mp4"));

    expect(harness.notices).toEqual([
      { code: "open.files-ignored", params: { names: ["film.mp4"] } },
    ]);
    expect(harness.dictionaries).toEqual([]);
  });

  it("does nothing when the user closes the dialog", async () => {
    const harness = new AppHarness();
    await settled();

    await harness.importDictionaries();

    expect(harness.fileAccess.dialogsShown).toBe(1);
    expect(harness.dictionaries).toEqual([]);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });

  it("shows no second dialog while one is open, whoever asked for it", async () => {
    const harness = new AppHarness();
    await settled();
    const choose = harness.fileAccess.nextPickPending();
    harness.app.commands.run({ id: "dict.import" });

    harness.app.commands.run({ id: "dict.import" });
    harness.app.commands.run({ id: "app.open-file" });
    expect(harness.fileAccess.dialogsShown).toBe(1);

    choose(dictionaryNamed("cs-en", "Czech"));
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
    ]);
    expect(harness.notices).toEqual([]);
  });

  it("queues a later pick behind the import that runs", async () => {
    const harness = new AppHarness();
    await settled();
    const letGo = harness.dictionaryStore.holdImports(0.25);
    await harness.importDictionaries(...dictionaryNamed("cs-en", "Czech"));

    await harness.importDictionaries(...dictionaryNamed("en-cs", "English"));
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "cs-en", state: "importing", progress: 0.25 },
      { id: ID_2, name: "en-cs", state: "importing", progress: 0 },
    ]);

    letGo();
    await settled();
    expect(harness.dictionaries).toEqual([
      { id: ID_1, name: "Czech", state: "imported" },
      { id: ID_2, name: "English", state: "imported" },
    ]);
  });
});
