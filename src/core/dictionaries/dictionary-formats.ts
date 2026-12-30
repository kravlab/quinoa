// The dictionary formats the app can import: a new one is one more entry here
// (SEAM-6).
import type { ArticleContent } from "../translation/translation-source.ts";
import type { DictionaryImporter } from "./dictionary-importer.ts";
import type { StoredDictionary } from "./dictionary-store.ts";
import { articleContents } from "./stardict/article-contents.ts";
import { stardict } from "./stardict/stardict.ts";

/** A format with what the app has to know of it besides its importer. */
export interface DictionaryFormat extends DictionaryImporter {
  /** What the names of its metadata start with in `meta`, before a dot. */
  readonly metadataPrefix: string;
  /**
   * The keys of the metadata whose values together tell one dictionary of the
   * format from every other (DICT-31).
   */
  readonly identityKeys: readonly string[];
  /**
   * What is shown of an article, from the `contentType` and the `body` that its
   * importer gave. Never throws: of a damaged one it gives what can be read.
   * `decodeUtf8` never fails either: what is invalid becomes U+FFFD.
   */
  readContents(
    contentType: string,
    body: Uint8Array,
    decodeUtf8: (bytes: Uint8Array) => string,
  ): readonly ArticleContent[];
}

/** Every format. */
export const DICTIONARY_FORMATS: readonly DictionaryFormat[] = [
  // DICT-6 names the metadata after the file it comes from.
  {
    ...stardict,
    metadataPrefix: "ifo",
    identityKeys: ["bookname", "wordcount", "idxfilesize"],
    readContents: articleContents,
  },
];

/** The entry with this `format`; asking for another one is a bug. */
export function dictionaryFormat(format: string): DictionaryFormat {
  const found = DICTIONARY_FORMATS.find((one) => one.format === format);
  if (!found) throw new Error(`There is no dictionary format "${format}".`);
  return found;
}

/**
 * The same text for all imports of one dictionary, as its format tells (DICT-31). One
 * of an unknown format can be listed too, but nobody knows of another import of it.
 */
export function identityOf({ id, format, metadata }: StoredDictionary): string {
  const known = DICTIONARY_FORMATS.find((one) => one.format === format);
  const values = known?.identityKeys.map((key) => metadata[key]) ?? [id];
  return JSON.stringify([format, ...values]);
}

/** Whether both are imports of one dictionary (DICT-31). */
export const isSameDictionary = (
  one: StoredDictionary,
  other: StoredDictionary,
): boolean => identityOf(one) === identityOf(other);

/** The ids of those among `all` that are other imports of the dictionary `one`. */
export const otherImportsOf = (
  one: StoredDictionary,
  all: Iterable<StoredDictionary>,
): readonly string[] =>
  Array.from(all)
    .filter((other) => other.id !== one.id && isSameDictionary(one, other))
    .map(({ id }) => id);
