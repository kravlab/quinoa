// What the dictionary pool holds as far as this tab knows (STORE-23).
import { isSameDictionary } from "./dictionary-formats.ts";
import type {
  DamagedDictionary,
  StoredDictionaries,
  StoredDictionary,
} from "./dictionary-store.ts";
import type { PoolState } from "./resolve-list.ts";

/** What this tab knows of the pool, which its own imports and removals change. */
export interface PoolContents {
  /** What the pool holds. */
  state(): PoolState;
  /** Counts the changes of this tab, so that an older answer of the store is known. */
  changes(): number;
  /** Adds what the store had when it opened, before all that this tab has imported. */
  opened(stored: StoredDictionaries): void;
  /** Takes over what the store holds now, whichever tab has changed it. */
  takeOver(stored: StoredDictionaries): void;
  /**
   * Adds a dictionary that this tab has imported, of which the pool has the
   * `otherImports` and no more: any other one that is known has gone, as when another
   * tab has removed it.
   */
  imported(dictionary: StoredDictionary, otherImports: readonly string[]): void;
  /** Takes away one whose file this tab has deleted, with all that was known of it. */
  removed(id: string): void;
  /** Forgets those that are gone, but none of these ids and no damaged one. */
  forgetGone(except: readonly string[]): void;
}

/** A pool of which nothing is known yet. */
export function createPoolContents({
  isUnfinished,
}: {
  /**
   * Whether this is an import, of any tab, that has not succeeded: the store can have
   * it for a moment.
   */
  isUnfinished: (id: string) => boolean;
}): PoolContents {
  /** Those that can be searched, in the order in which this tab has heard of them. */
  let dictionaries: readonly StoredDictionary[] = [];
  let damaged: readonly DamagedDictionary[] = [];
  /** What was known of those that are gone. */
  let gone: readonly StoredDictionary[] = [];
  let changes = 0;
  /** Finds one that is in the pool or gone. */
  const describe = (id: string) =>
    [...dictionaries, ...gone].find((one) => one.id === id);
  /**
   * The dictionaries of an answer whose import has succeeded. One that is known already
   * is among them, as this tab can hear of its import only after it.
   */
  const finished = (stored: StoredDictionaries) =>
    stored.dictionaries.filter(
      ({ id }) =>
        !isUnfinished(id) || dictionaries.some((known) => known.id === id),
    );

  return {
    state: () => ({
      dictionaries,
      damaged: damaged.map(({ id }) => id),
      describe,
    }),
    changes: () => changes,
    opened(stored) {
      dictionaries = [...finished(stored), ...dictionaries];
      damaged = stored.damaged;
    },
    takeOver(stored) {
      const now = finished(stored);
      const before = dictionaries;
      // An import never changes, so what is known of it stays the same object.
      const kept = before.filter(({ id }) => now.some((one) => one.id === id));
      gone = [...gone, ...before.filter((one) => !kept.includes(one))].filter(
        ({ id }) => !now.some((one) => one.id === id),
      );
      dictionaries = [
        ...kept,
        ...now.filter(({ id }) => !kept.some((one) => one.id === id)),
      ];
      damaged = stored.damaged;
    },
    imported(dictionary, otherImports) {
      changes += 1;
      /**
       * Whether `one` stays after this import: another import of the same dictionary
       * goes, unless the pool is said to have it still.
       */
      const staysAfterImport = (one: StoredDictionary) =>
        otherImports.includes(one.id) || !isSameDictionary(one, dictionary);
      dictionaries = [...dictionaries.filter(staysAfterImport), dictionary];
      gone = gone.filter(staysAfterImport);
    },
    removed(id) {
      changes += 1;
      dictionaries = dictionaries.filter((one) => one.id !== id);
      damaged = damaged.filter((one) => one.id !== id);
      gone = gone.filter((one) => one.id !== id);
    },
    forgetGone(except) {
      gone = gone.filter(
        ({ id }) => except.includes(id) || damaged.some((one) => one.id === id),
      );
    },
  };
}
