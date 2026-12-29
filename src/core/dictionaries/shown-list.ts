// The rows of the dictionary settings and the dictionaries that are searched, as
// they follow from all that a tab knows (DICT-25, STORE-23).
import { createValue, type Observable } from "../observable.ts";
import { isSameDictionary } from "./dictionary-formats.ts";
import {
  createDictionaryList,
  damagedRow,
  importedRow,
  isStored,
  type DictionaryList,
  type DictionaryRow,
  type ImportRow,
} from "./dictionary-list.ts";
import type { StoredDictionary } from "./dictionary-store.ts";
import { inOrder } from "./in-order.ts";
import type { PoolState, ResolvedDictionary } from "./resolve-list.ts";

/** All that is to be listed. */
export interface ListContents {
  /** The dictionaries of the pool in their order. */
  readonly stored: readonly ResolvedDictionary[];
  /**
   * The rows of the imports of this tab, then those of the others, each oldest first.
   * One of `stored` goes before the row of its import, which another tab may not have
   * ended yet.
   */
  readonly imports: readonly ImportRow[];
  readonly describe: PoolState["describe"];
  /** Whether this one of `stored` has no row for now, but keeps its place. */
  isHidden(id: string): boolean;
  /** Whether a lookup of this tab has found this dictionary damaged. */
  isFoundDamaged(id: string): boolean;
}

/** The dictionaries that are searched, and whose change has led to them. */
export interface EnabledDictionaries {
  /** The imported dictionaries that are enabled, in the order of their Tabs. */
  readonly dictionaries: readonly StoredDictionary[];
  /** Whether another tab has made the last change of them (POP-27). */
  readonly changedElsewhere: boolean;
}

/** What is shown, of which nothing changes but by `show`. */
export interface ShownList {
  readonly list: Pick<DictionaryList, "subscribe" | "get" | "find">;
  readonly enabled: Observable<EnabledDictionaries>;
  /** Gives those of these ids that have no place yet the first ones, in this order. */
  putFirst(ids: readonly string[]): void;
  /**
   * Shows `contents`, which another tab has changed if `changedElsewhere`; what stays
   * as it is stays the same object. Gives the ids of the dictionaries whose rows have
   * gone.
   */
  show(contents: ListContents, changedElsewhere: boolean): readonly string[];
}

/** Whether both have the same items in the same order. */
const hasSameItems = (one: readonly unknown[], other: readonly unknown[]) =>
  one.length === other.length && one.every((item, at) => item === other[at]);

/**
 * The ids to list in their order. Each keeps the place it has in `before`. What has
 * replaced a dictionary takes its place, whichever tab has done it, and what is new
 * comes last. The dictionaries of the pool share their places in their own order.
 */
function placesOf(
  before: readonly string[],
  { stored, imports, describe }: ListContents,
): readonly string[] {
  const listed = new Set([...stored, ...imports].map(({ id }) => id));
  let ids = before;
  for (const { id, dictionary, replaced } of stored) {
    const older = ids.find((one) => {
      if (listed.has(one)) return false;
      const other = describe(one);
      return (
        replaced.includes(one) ||
        (dictionary && other && isSameDictionary(dictionary, other))
      );
    });
    if (older === undefined) continue;
    ids = ids.flatMap((one) =>
      one === older ? [id] : one === id ? [] : [one],
    );
  }
  const kept = ids.filter((id) => listed.has(id));
  const added = Array.from(listed).filter((id) => !kept.includes(id));
  return inOrder(
    [...kept, ...added].map((id) => ({ id })),
    stored.map(({ id }) => id),
  ).map(({ id }) => id);
}

/** A list without rows. */
export function createShownList(): ShownList {
  const list = createDictionaryList();
  const enabled = createValue<EnabledDictionaries>({
    dictionaries: [],
    changedElsewhere: false,
  });
  /** The places of all rows, also of those that are hidden. */
  let places: readonly string[] = [];

  /** The row of a dictionary of the pool; the one that it has when nothing differs. */
  const rowOf = (
    { id, dictionary, entry }: ResolvedDictionary,
    isFoundDamaged: boolean,
  ): DictionaryRow => {
    const now = list.find(id);
    const isEnabled = entry?.enabled ?? true;
    if (!dictionary) {
      return now?.state === "damaged" && now.enabled === isEnabled
        ? now
        : damagedRow(id, isEnabled);
    }
    // The mark in the entry of an older import says nothing about this one.
    const damaged = isFoundDamaged || (entry?.id === id && entry.damaged);
    return now?.state === "imported" &&
      now.enabled === isEnabled &&
      (now.damaged !== null) === damaged
      ? now
      : importedRow(dictionary, { enabled: isEnabled, damaged });
  };

  return {
    list,
    enabled,
    putFirst(ids) {
      places = Array.from(
        new Set([...ids.filter((id) => !places.includes(id)), ...places]),
      );
    },
    show(contents, changedElsewhere) {
      const { stored, imports, describe, isHidden, isFoundDamaged } = contents;
      places = placesOf(places, contents);
      const byId = new Map<string, DictionaryRow>(
        imports.map((row) => [row.id, row]),
      );
      for (const one of stored) {
        if (isHidden(one.id)) byId.delete(one.id);
        else byId.set(one.id, rowOf(one, isFoundDamaged(one.id)));
      }
      const before = list.get();
      const rows = places.flatMap((id) => byId.get(id) ?? []);
      if (!hasSameItems(rows, before)) list.set(rows);
      const dictionaries = rows
        .filter((row) => row.state === "imported" && row.enabled)
        .flatMap(({ id }) => describe(id) ?? []);
      if (!hasSameItems(dictionaries, enabled.get().dictionaries)) {
        enabled.set({ dictionaries, changedElsewhere });
      }
      return before
        .filter((row) => isStored(row) && !byId.has(row.id))
        .map(({ id }) => id);
    },
  };
}
