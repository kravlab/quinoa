// The .syn: other words for the entries of a StarDict dictionary.
import type { PickedFile } from "../../file-access.ts";
import { ImportFailure, type ImportTools } from "../dictionary-importer.ts";
import type { DictionaryInfo } from "./info.ts";
import { joined } from "../file-chunks.ts";
import { chunksOf } from "./reading.ts";
import { Records } from "./records.ts";

/** The synonyms of an entry, as bytes, in the order of the .syn. */
export type Synonyms = (entry: number) => readonly Uint8Array[];

/**
 * Reads the .syn and checks it against what the .ifo says. Without the file, null,
 * no entry has synonyms.
 */
export async function readSynonyms(
  file: PickedFile | null,
  { wordcount: entryCount, synwordcount }: DictionaryInfo,
  tools: ImportTools,
): Promise<Synonyms> {
  if (!file) return () => [];
  // The number of a record is that of its entry.
  const records = new Records(await joined(chunksOf(file, tools)), 4);
  if (synwordcount !== null && records.count !== synwordcount) {
    throw new ImportFailure(
      "damaged",
      `The .syn has ${records.count} words, not ${synwordcount}.`,
    );
  }
  // Chains instead of a list for each entry: the first record of every entry and,
  // for every record, the next one of the same entry; -1 ends a chain.
  const first = new Int32Array(entryCount).fill(-1);
  const next = new Int32Array(records.count);
  // From the last to the first, so that a chain has the order of the file.
  for (let record = records.count - 1; record >= 0; record -= 1) {
    const entry = records.uint32(record, 0);
    if (entry >= entryCount) {
      throw new ImportFailure("damaged", `The .syn names entry ${entry}.`);
    }
    next[record] = first[entry]!;
    first[entry] = record;
  }
  return (entry) => {
    const words: Uint8Array[] = [];
    for (let record = first[entry]!; record >= 0; record = next[record]!) {
      words.push(records.word(record));
    }
    return words;
  };
}
