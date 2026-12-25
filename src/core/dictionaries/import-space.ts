// Whether the storage has room for the dictionaries of a pick (DICT-9, DICT-28).
import type { Report } from "../codes.ts";
import type { StorageSpace } from "../storage-quota.ts";
import type { DictionaryFiles } from "./dictionary-importer.ts";

/**
 * How many bytes of free space a pick needs for each byte of its files, which may
 * be packed and get indexes once imported (DICT-28). To be checked against the
 * measurements of QA-19.
 */
const SPACE_FACTOR = 4;

/**
 * What to report when `space` has no room for all of `dictionaries` together,
 * those that miss a file included; null when it has.
 */
export function lackOfSpace(
  dictionaries: readonly DictionaryFiles[],
  { usage, quota }: StorageSpace,
): Report | null {
  const pickedBytes = dictionaries
    .flatMap(({ files }) => files)
    .reduce((sum, { size }) => sum + size, 0);
  const neededBytes = SPACE_FACTOR * pickedBytes;
  // Both are estimates, so the usage can be above the quota.
  const freeBytes = Math.max(0, quota - usage);
  if (freeBytes >= neededBytes) return null;
  return {
    code: "dict.not-enough-space",
    params: { neededBytes, freeBytes },
  };
}
