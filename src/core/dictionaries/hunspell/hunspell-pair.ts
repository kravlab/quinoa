// Which picked files make up the Hunspell pair of a pick (DICT-30). Only names
// are looked at, never the content.
import type { PickedFile } from "../../file-access.ts";
import {
  byCodePoints,
  findByBaseName,
  hasExtension,
} from "../../file-names.ts";
import type { HunspellPair } from "../dictionary-store.ts";

/** What the files of a pick give to Hunspell. */
export interface HunspellPick {
  /** The pair to make forms with; null when there is none to apply. */
  readonly pair: HunspellPair | null;
  /** The files that the pair does not use, in the order of the pick. */
  readonly others: readonly PickedFile[];
}

/** The name without its extension, ".aff" or ".dic". */
const baseNameOf = (name: string) => name.slice(0, -4);

/**
 * Every pair that these files make by their base names, each file in one at most.
 * An .aff takes a .dic whose base name is equal in case before any takes one that
 * differs in case, so that none takes what belongs to another (OPEN-15).
 */
function pairsOf(files: readonly PickedFile[]): HunspellPair[] {
  const affs = files
    .filter(({ name }) => hasExtension(name, ".aff"))
    .toSorted((one, other) => byCodePoints(one.name, other.name));
  const pairs: HunspellPair[] = [];
  /** The files that are in a pair. */
  const taken = new Set<PickedFile>();
  for (const equalInCase of [true, false]) {
    for (const aff of affs) {
      if (taken.has(aff)) continue;
      const base = baseNameOf(aff.name);
      const free = files.filter(
        (file) => hasExtension(file.name, ".dic") && !taken.has(file),
      );
      const dic = findByBaseName(base, free, baseNameOf);
      if (!dic || (equalInCase && baseNameOf(dic.name) !== base)) continue;
      pairs.push({ aff, dic });
      taken.add(aff).add(dic);
    }
  }
  return pairs;
}

/**
 * Takes the Hunspell pair out of these files, which there is when they make
 * exactly one (DICT-30).
 */
export function recognizeHunspellPair(
  files: readonly PickedFile[],
): HunspellPick {
  const [pair, ...more] = pairsOf(files);
  if (!pair || more.length > 0) return { pair: null, others: files };
  return {
    pair,
    others: files.filter((file) => file !== pair.aff && file !== pair.dic),
  };
}
