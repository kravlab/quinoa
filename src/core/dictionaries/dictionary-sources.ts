// The imported dictionaries as Translation sources: the type of them that the app
// has itself (ARCH-16).
import { createValue, read, type Observable } from "../observable.ts";
import type { TextDecoding } from "../text-decoding.ts";
import type {
  TranslationSource,
  TranslationSourceType,
} from "../translation/translation-source.ts";
import { dictionaryFormat, identityOf } from "./dictionary-formats.ts";
import {
  LookupFailure,
  type DictionaryStore,
  type StoredArticle,
  type StoredDictionary,
} from "./dictionary-store.ts";
import { KEY_NORMALIZER_VERSION } from "./key-normalizer.ts";
import type { EnabledDictionaries } from "./shown-list.ts";
import { lookUpWord } from "./word-lookup.ts";

/**
 * The type whose sources are `dictionaries`, in their order, without those that
 * have to be imported again before they can be searched (DICT-13).
 */
export function createDictionarySources({
  dictionaries,
  store,
  textDecoding,
  onDamaged,
}: {
  dictionaries: Observable<EnabledDictionaries>;
  store: Pick<DictionaryStore, "find">;
  textDecoding: TextDecoding;
  /**
   * Told the id of a dictionary at every lookup that finds it damaged (DICT-20),
   * whose result is a failure besides.
   */
  onDamaged(id: string, cause: LookupFailure): void;
}): TranslationSourceType {
  /** What a format reads the texts of its articles with. */
  const decodeUtf8 = (bytes: Uint8Array) => textDecoding.decode(bytes, "utf-8");
  /** The Translation source of one dictionary. */
  const sourceOf = (dictionary: StoredDictionary): TranslationSource => ({
    id: dictionary.id,
    name: dictionary.name,
    original: identityOf(dictionary),
    translates: ["word"],
    shownIn: "tab",
    async lookUp({ text }, signal) {
      const { id, format } = dictionary;
      // The store is not asked at all for a text without a key.
      signal.throwIfAborted();
      let stored: readonly StoredArticle[];
      try {
        stored = await lookUpWord(text, (by, key) =>
          store.find(id, by, key, signal),
        );
      } catch (cause) {
        if (!(cause instanceof LookupFailure)) throw cause;
        if (cause.reason === "damaged") onDamaged(id, cause);
        const params = { dictionary: id };
        const report = { code: "dict.not-readable", params } as const;
        return { kind: "failed", report, cause };
      }
      if (stored.length === 0) return { kind: "not-found" };
      const { readContents } = dictionaryFormat(format);
      const articles = stored.map(({ headword, contentType, body }) => ({
        headword,
        contents: readContents(contentType, body, decodeUtf8),
      }));
      return { kind: "found", articles };
    },
  });
  const sources = createValue<readonly TranslationSource[]>([]);
  dictionaries.subscribe(({ dictionaries: now }) => {
    // The keys of the others are not those that a Word is searched by (DICT-13).
    const usable = now.filter(
      (one) => one.keyNormalizerVersion === KEY_NORMALIZER_VERSION,
    );
    sources.set(usable.map(sourceOf));
  });
  return {
    id: "imported-dictionary",
    sources,
    isChangedElsewhere: () => read(dictionaries).changedElsewhere,
  };
}
