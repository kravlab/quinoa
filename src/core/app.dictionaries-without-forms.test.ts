// Dictionaries imported without word forms because their Hunspell pair cannot be
// used, through the app (DICT-24, DICT-29, ERR-20).
import { describe, expect, it } from "vitest";
import type { FormsFailureReason } from "./dictionaries/forms-failure.ts";
import type { PickedFile } from "./file-access.ts";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { clickWord, tabsOf, withWords } from "./testing/clicked-word.ts";
import { ID_1, ID_2 } from "./testing/fake-id-generator.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";
import {
  damagedPair,
  dictionaryWithHeadword,
} from "./testing/hunspell-picks.ts";
import { numbering } from "./testing/import-with-forms.ts";
import { nextVisit, runSettled } from "./testing/managed-dictionaries.ts";
import { dictionaryNamed, IMPORTED } from "./testing/picked-dictionaries.ts";
import { binary } from "./testing/stardict-files.ts";

/** A Hunspell pair that cannot be used, by the reason of it. */
const UNUSABLE: Record<FormsFailureReason, () => PickedFile[]> = {
  // 101 forms of each of 1,000 entries, which is one too many on average.
  "too-many-forms": () => [
    new FakePickedFile("en.aff", binary(numbering("S", 101))),
    new FakePickedFile("en.dic", binary(`1000\n${"panic/S\n".repeat(1000)}`)),
  ],
  damaged: damagedPair,
  // Deleted between the pick and the read.
  unreadable: () => {
    const aff = new FakePickedFile("en.aff", binary("SET UTF-8\n"));
    aff.makeUnreadable();
    return [aff, new FakePickedFile("en.dic")];
  },
};

const REASONS = Object.keys(UNUSABLE) as FormsFailureReason[];

/** What is said of the dictionary `dictionary` that names itself `name`. */
const unusable = (
  dictionary: string,
  name: string,
  reason: FormsFailureReason,
) => ({
  code: "dict.hunspell-unusable",
  params: { dictionary, name, reason },
});

/** The app after a pick of "Czech" with the unusable pair of this reason. */
async function importedWithout(reason: FormsFailureReason) {
  const harness = new AppHarness();
  await settled();
  await harness.importDictionaries(
    ...dictionaryWithHeadword("panic", "Czech"),
    ...UNUSABLE[reason](),
  );
  // The pauses while so many forms are made take longer than an import without.
  await settled();
  return harness;
}

describe("a dictionary whose Hunspell pair cannot be used", () => {
  it.each(REASONS)(
    "is told of by a Notice and a log entry with the cause: %s (ERR-17, ERR-20)",
    async (reason) => {
      const harness = await importedWithout(reason);

      const report = unusable(ID_1, "Czech", reason);
      expect(harness.notices).toEqual([report]);
      expect(harness.logger.entries).toEqual([
        {
          ...report,
          level: "warning",
          cause: expect.objectContaining({ name: "FormsFailure", reason }),
        },
      ]);
    },
  );

  it.each(REASONS)(
    "is imported all the same, and its row says so: %s (ERR-4, ERR-20)",
    async (reason) => {
      const harness = await importedWithout(reason);

      expect(harness.dictionaries).toEqual([
        {
          id: ID_1,
          name: "Czech",
          ...IMPORTED,
          withoutForms: unusable(ID_1, "Czech", reason),
        },
      ]);
    },
  );

  it("is told of for every dictionary of the pick on its own (DICT-30)", async () => {
    const harness = new AppHarness();
    await settled();

    await harness.importDictionaries(
      ...dictionaryWithHeadword("panic", "Czech"),
      ...dictionaryWithHeadword("panic", "English"),
      ...UNUSABLE.damaged(),
    );
    // Two imports with a form-generation step take longer than one.
    await settled();

    const czech = unusable(ID_1, "Czech", "damaged");
    const english = unusable(ID_2, "English", "damaged");
    // Newest first.
    expect(harness.notices).toEqual([english, czech]);
    expect(harness.logger.entries).toMatchObject([czech, english]);
    expect(harness.dictionaries).toMatchObject([
      { withoutForms: czech },
      { withoutForms: english },
    ]);
  });

  it("has its Tab and is searched all the same (DICT-24)", async () => {
    const harness = await withWords();
    await harness.importDictionaries(
      ...dictionaryWithHeadword("panic", "Czech"),
      ...UNUSABLE.damaged(),
    );

    clickWord(harness, "panic");
    await settled();

    const tabs = tabsOf(harness);
    expect(tabs.map(({ name }) => name)).toEqual(["Czech"]);
    expect(read(tabs[0]!.lookup)).toMatchObject({
      kind: "found",
      articles: [{ headword: "panic" }],
    });
  });

  it("says so on its row at a later visit too, without a Notice or a log entry (ERR-20)", async () => {
    const first = await importedWithout("damaged");

    const second = await nextVisit(first);

    expect(second.dictionaries).toEqual([
      {
        id: ID_1,
        name: "Czech",
        ...IMPORTED,
        withoutForms: unusable(ID_1, "Czech", "damaged"),
      },
    ]);
    expect(second.notices).toEqual([]);
    expect(second.logger.entries).toEqual([]);
  });

  it("keeps the note on its row when it is moved, disabled or enabled (ERR-4)", async () => {
    const harness = await importedWithout("damaged");
    await harness.importDictionaries(...dictionaryNamed("other", "Other"));
    const note = unusable(ID_1, "Czech", "damaged");
    /** Enables or disables the dictionary without forms. */
    const setEnabled = (enabled: boolean) =>
      runSettled(harness, {
        id: "dict.set-enabled",
        args: { dictionary: ID_1, enabled },
      });

    await runSettled(harness, {
      id: "dict.move",
      args: { dictionary: ID_1, place: 1 },
    });
    expect(harness.dictionaries[1]).toMatchObject({ withoutForms: note });

    await setEnabled(false);
    expect(harness.dictionaries[1]).toMatchObject({ withoutForms: note });
    expect((await nextVisit(harness)).dictionaries[1]).toMatchObject({
      enabled: false,
      withoutForms: note,
    });

    await setEnabled(true);
    expect(harness.dictionaries[1]).toMatchObject({ withoutForms: note });
  });
});

describe("the Notice about a dictionary without word forms", () => {
  it("closes when its dictionary is removed, and no other (ERR-6, DICT-32)", async () => {
    const harness = await importedWithout("damaged");
    await harness.importDictionaries(
      ...dictionaryWithHeadword("panic", "English"),
      ...UNUSABLE.damaged(),
    );
    const english = harness.dictionaries[1]!.id;

    await runSettled(harness, {
      id: "dict.remove",
      args: { dictionary: ID_1 },
    });

    expect(harness.notices).toEqual([unusable(english, "English", "damaged")]);
  });

  it("goes with the note when a good import replaces the dictionary (DICT-31, ERR-6)", async () => {
    const harness = await importedWithout("damaged");

    await harness.importDictionaries(
      ...dictionaryWithHeadword("panic", "Czech"),
    );

    const [czech] = harness.dictionaries;
    expect(czech!.id).not.toBe(ID_1);
    expect(harness.dictionaries).toEqual([
      { id: czech!.id, name: "Czech", ...IMPORTED },
    ]);
    expect(harness.notices).toEqual([]);
  });

  it("gives way to that of another unusable import of the dictionary, as the note does (DICT-31)", async () => {
    const harness = await importedWithout("damaged");

    await harness.importDictionaries(
      ...dictionaryWithHeadword("panic", "Czech"),
      ...UNUSABLE.unreadable(),
    );

    const [czech] = harness.dictionaries;
    expect(czech!.id).not.toBe(ID_1);
    const report = unusable(czech!.id, "Czech", "unreadable");
    expect(harness.dictionaries).toEqual([
      { id: czech!.id, name: "Czech", ...IMPORTED, withoutForms: report },
    ]);
    expect(harness.notices).toEqual([report]);
  });
});
