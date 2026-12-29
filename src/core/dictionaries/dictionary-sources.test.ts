// The imported dictionaries as Translation sources (ARCH-16, QA-2).
import { describe, expect, it } from "vitest";
import { createValue, read, type Observable } from "../observable.ts";
import { FakeDictionaryStore } from "../testing/fake-dictionary-store.ts";
import { FakeTextDecoding } from "../testing/fake-text-decoding.ts";
import { idxRecord, starDictFiles } from "../testing/stardict-files.ts";
import {
  describeTranslationSourceContract,
  type KnownArticles,
} from "../translation-source.contract.ts";
import { createDictionarySources } from "./dictionary-sources.ts";
import { importStarDict, small } from "./dictionary-store-harness.contract.ts";
import type { StoredDictionary } from "./dictionary-store.ts";
import type { EnabledDictionaries } from "./shown-list.ts";

/** The files of a dictionary with these articles, each field with its type. */
function filesOf(known: KnownArticles) {
  let idx = "";
  let dict = "";
  const articles = Array.from(known.values()).flat();
  for (const { headword, contents } of articles) {
    const body = contents
      .map(({ contentType, body }) => `${contentType}${body}\0`)
      .join("");
    idx += idxRecord(headword, dict.length, body.length);
    dict += body;
  }
  const wordcount = `${articles.length}`;
  return starDictFiles({
    ifo: { wordcount, sametypesequence: null },
    idx,
    dict,
  });
}

/** The dictionaries as the app gives them, which no other tab has changed. */
const searched = (dictionaries: readonly StoredDictionary[]) =>
  createValue({ dictionaries, changedElsewhere: false });

describeTranslationSourceContract("An imported dictionary", async (known) => {
  const store = new FakeDictionaryStore();
  await store.open();
  const dictionary = await importStarDict(store, "a", filesOf(known));
  const { sources } = createDictionarySources({
    dictionaries: searched([dictionary]),
    store,
    textDecoding: new FakeTextDecoding(),
    /** Takes no note of a damaged one. */
    onDamaged() {},
  });
  return { source: read(sources)[0]!, holdLookups: () => store.holdFinds() };
});

describe("the sources of the imported dictionaries", () => {
  /** The type with these dictionaries. */
  const typeWith = (dictionaries: Observable<EnabledDictionaries>) =>
    createDictionarySources({
      dictionaries,
      store: new FakeDictionaryStore(),
      textDecoding: new FakeTextDecoding(),
      /** Takes no note of a damaged one. */
      onDamaged() {},
    });

  it("leave out one whose keys were made by other rules than those of the app (DICT-13)", () => {
    const { sources } = typeWith(
      searched([
        { ...small("old"), keyNormalizerVersion: 0 },
        small("same"),
        { ...small("new"), keyNormalizerVersion: 2 },
      ]),
    );

    expect(read(sources).map(({ id }) => id)).toEqual(["same"]);
  });

  it("are cancelled also for a text with no key to search by (ARCH-23)", async () => {
    const { sources } = typeWith(searched([small("a")]));
    const reason = { because: "another Word" };

    const lookup = read(sources)[0]!.lookUp(
      { text: "?", kind: "word", context: "?" },
      AbortSignal.abort(reason),
    );

    await expect(lookup).rejects.toBe(reason);
  });
});
