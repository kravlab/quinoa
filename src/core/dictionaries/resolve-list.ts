// The dictionaries that a tab lists, from what the pool holds and what the
// Dictionary list says of it (STORE-21, STORE-23, DICT-31).
import type { DictionaryListEntry } from "../records.ts";
import type { Entries } from "./dictionary-entries.ts";
import { isSameDictionary } from "./dictionary-formats.ts";
import type { StoredDictionary } from "./dictionary-store.ts";

/** One dictionary to list. */
export interface ResolvedDictionary {
  readonly id: string;
  /** What the store has told of it; null for one that could not be opened. */
  readonly dictionary: StoredDictionary | null;
  /**
   * Its entry, or that of a dictionary it has replaced as long as it has none of
   * its own; null without either.
   */
  readonly entry: DictionaryListEntry | null;
  /**
   * The ids of the dictionaries that it has replaced and that may still have their
   * files or an entry (DICT-31).
   */
  readonly replaced: readonly string[];
}

/** What the pool holds and what is known of it. */
export interface PoolState {
  readonly dictionaries: readonly StoredDictionary[];
  /** The ids of those that could not be opened. */
  readonly damaged: readonly string[];
  /** What is known of a dictionary, also of one that is gone. */
  describe(id: string): StoredDictionary | undefined;
}

/**
 * Whether `newer` takes the place of the dictionary `older`, as it has replaced it
 * or is another import of it (DICT-31). Which of two imports is the newer one is
 * for the caller to know.
 */
export function takesPlaceOf(
  { dictionary, replaced }: Pick<ResolvedDictionary, "dictionary" | "replaced">,
  older: string,
  describe: PoolState["describe"],
): boolean {
  if (replaced.includes(older)) return true;
  const other = describe(older);
  return !!dictionary && !!other && isSameDictionary(dictionary, other);
}

/** A place in the list, which its entry gives, and who has it now. */
interface Place {
  readonly id: string;
  readonly entry: DictionaryListEntry;
  readonly replaced: readonly string[];
}

/**
 * The dictionaries of `pool` in the order of `entries`, those without one last. A
 * dictionary without an entry that is another import of one with an entry was
 * imported later, as the entry of a replacement is written last: it has the place of
 * that one, which is not listed, also when its file has gone already. `replacements`
 * are those of this tab whose older files may still be there: the ids of the older
 * ones by that of the newer one.
 */
export function resolveList(
  { dictionaries, damaged, describe }: PoolState,
  entries: Entries,
  replacements: ReadonlyMap<string, readonly string[]>,
): readonly ResolvedDictionary[] {
  const replacedHere = new Set(Array.from(replacements.values()).flat());
  const held = [
    ...dictionaries.map((dictionary) => ({ id: dictionary.id, dictionary })),
    ...damaged.map((id) => ({ id, dictionary: null })),
  ].filter(({ id }) => !replacedHere.has(id));
  let places: readonly Place[] = entries.map((entry) => ({
    id: entry.id,
    entry,
    replaced: [],
  }));
  const last: ResolvedDictionary[] = [];
  for (const { id, dictionary } of held) {
    const olders = replacements.get(id);
    // Whatever has taken its place meanwhile is a later import.
    if (!olders && entries.some((entry) => entry.id === id)) continue;
    /** Whether the dictionary at this place is `id` or one that it has replaced. */
    const isTaken = (place: Place) =>
      place.id === id ||
      takesPlaceOf({ dictionary, replaced: olders ?? [] }, place.id, describe);
    const taken = places.filter(isTaken);
    const replaced = Array.from(
      new Set([
        ...taken.flatMap((place) => [...place.replaced, place.id]),
        ...(olders ?? []),
      ]),
    ).filter((one) => one !== id);
    const [first] = taken;
    if (!first) {
      last.push({ id, dictionary, entry: null, replaced });
      continue;
    }
    places = places.flatMap((place) => {
      if (place === first) return [{ id, entry: first.entry, replaced }];
      return taken.includes(place) ? [] : [place];
    });
  }
  const inPlaces = places.flatMap((place) => {
    const found = held.find(({ id }) => id === place.id);
    return found ? [{ ...place, dictionary: found.dictionary }] : [];
  });
  return [...inPlaces, ...last];
}
