// Which dictionaries, of any format, are in the files of one pick (DICT-4).
import type { PickedFile } from "../file-access.ts";
import { DICTIONARY_FORMATS } from "./dictionary-formats.ts";
import type { DictionaryFiles } from "./dictionary-importer.ts";
import type { HunspellPair } from "./dictionary-store.ts";
import { recognizeHunspellPair } from "./hunspell/hunspell-pair.ts";

/** The files of a dictionary, with the `format` that recognized them. */
export interface RecognizedDictionary extends DictionaryFiles {
  readonly format: string;
}

/** What a pick consists of. */
export interface RecognizedPick {
  /** Those of one format in the order of the pick. */
  readonly dictionaries: readonly RecognizedDictionary[];
  /**
   * What makes the forms of all of them; null when they get none, and when none
   * of them is complete (DICT-30).
   */
  readonly hunspell: HunspellPair | null;
  /**
   * The files that neither a format nor the Hunspell pair uses, in the order of
   * the pick (DICT-26).
   */
  readonly others: readonly PickedFile[];
}

/**
 * Sorts the files of a pick; each format sees what those before it left, and
 * Hunspell what all of them left.
 */
export function recognizeDictionaries(
  files: readonly PickedFile[],
): RecognizedPick {
  const dictionaries: RecognizedDictionary[] = [];
  let others = files;
  for (const { format, recognize } of DICTIONARY_FORMATS) {
    const recognized = recognize(others);
    dictionaries.push(
      ...recognized.dictionaries.map((found) => ({ ...found, format })),
    );
    others = recognized.others;
  }
  // Without a complete dictionary nothing is imported, so there is nothing that a
  // pair could make forms of.
  if (!dictionaries.some(({ complete }) => complete)) {
    return { dictionaries, hunspell: null, others };
  }
  const { pair, others: unused } = recognizeHunspellPair(others);
  return { dictionaries, hunspell: pair, others: unused };
}
