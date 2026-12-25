// Which dictionaries, of any format, are in the files of one pick (DICT-4).
import type { PickedFile } from "../file-access.ts";
import { DICTIONARY_FORMATS } from "./dictionary-formats.ts";
import type { DictionaryFiles } from "./dictionary-importer.ts";

/** The files of a dictionary, with the `format` that recognized them. */
export interface RecognizedDictionary extends DictionaryFiles {
  readonly format: string;
}

/** What a pick consists of. */
export interface RecognizedPick {
  /** Those of one format in the order of the pick. */
  readonly dictionaries: readonly RecognizedDictionary[];
  /** The files that no format uses, in the order of the pick (DICT-26). */
  readonly others: readonly PickedFile[];
}

/** Sorts the files of a pick; each format sees what those before it left. */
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
  return { dictionaries, others };
}
