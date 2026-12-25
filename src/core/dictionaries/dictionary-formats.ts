// The dictionary formats the app can import: a new one is one more entry here
// (SEAM-6).
import type { DictionaryImporter } from "./dictionary-importer.ts";
import { stardict } from "./stardict/stardict.ts";

/** A format with what the shared writer has to know of it besides. */
export interface DictionaryFormat extends DictionaryImporter {
  /** What the names of its metadata start with in `meta`, before a dot. */
  readonly metadataPrefix: string;
}

/** Every format. */
export const DICTIONARY_FORMATS: readonly DictionaryFormat[] = [
  // DICT-6 names the metadata after the file it comes from.
  { ...stardict, metadataPrefix: "ifo" },
];

/** The entry with this `format`; asking for another one is a bug. */
export function dictionaryFormat(format: string): DictionaryFormat {
  const found = DICTIONARY_FORMATS.find((one) => one.format === format);
  if (!found) throw new Error(`There is no dictionary format "${format}".`);
  return found;
}
