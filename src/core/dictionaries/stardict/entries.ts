// The .idx: the Headwords of a StarDict dictionary and where their articles are.
import type { PickedFile } from "../../file-access.ts";
import { ImportFailure, type ImportTools } from "../dictionary-importer.ts";
import type { DictionaryInfo } from "./info.ts";
import { joined } from "../file-chunks.ts";
import { chunksOf } from "./reading.ts";
import { Records } from "./records.ts";

/** The entries of a dictionary, by their numbers in the .idx. */
export interface Entries {
  readonly count: number;
  /** The bytes of the Headword. */
  headword(index: number): Uint8Array;
  /** Where the article starts in the unpacked .dict. */
  offset(index: number): number;
  /** The size of the article. */
  size(index: number): number;
}

/** Reads the .idx and checks it against what the .ifo says of it. */
export async function readEntries(
  file: PickedFile,
  { wordcount, idxfilesize, wideOffsets }: DictionaryInfo,
  tools: ImportTools,
): Promise<Entries> {
  const bytes = await joined(chunksOf(file, tools), idxfilesize);
  if (bytes.length < idxfilesize) {
    throw new ImportFailure("damaged", "The .idx is shorter than idxfilesize.");
  }
  // The numbers of a record are the offset, of 4 or 8 bytes, and the size.
  const records = new Records(bytes, wideOffsets ? 12 : 8);
  if (records.count !== wordcount) {
    throw new ImportFailure(
      "damaged",
      `The .idx has ${records.count} entries, not ${wordcount}.`,
    );
  }
  return {
    count: records.count,
    headword: (index) => records.word(index),
    // From 2^53 on the sum is not exact, but far beyond the end of any .dict.
    offset: wideOffsets
      ? (index) => records.uint32(index, 0) * 2 ** 32 + records.uint32(index, 4)
      : (index) => records.uint32(index, 0),
    size: (index) => records.uint32(index, wideOffsets ? 8 : 4),
  };
}
