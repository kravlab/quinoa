// Whether the storage has room for the dictionaries of a pick (DICT-9, DICT-28).
import type { Report } from "../codes.ts";
import type { StorageSpace } from "../storage-quota.ts";
import type { DictionaryFiles } from "./dictionary-importer.ts";
import type { HunspellPair } from "./dictionary-store.ts";

/**
 * How many bytes of free space a pick needs for each byte of its files, which may
 * be packed and get indexes once imported (DICT-28). The benchmarks of QA-19
 * check it against the storage that an import takes.
 */
export const SPACE_FACTOR = 5;

/**
 * What to report when `space` has no room for all of `dictionaries` together,
 * those that miss a file included, with the Hunspell pair that they are imported
 * with; null when it has.
 */
export function lackOfSpace(
  dictionaries: readonly DictionaryFiles[],
  hunspell: HunspellPair | null,
  { usage, quota }: StorageSpace,
): Report | null {
  // The pair counts once, however many dictionaries it applies to.
  const pair = hunspell ? [hunspell.aff, hunspell.dic] : [];
  const pickedBytes = dictionaries
    .flatMap(({ files }) => files)
    .concat(pair)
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
