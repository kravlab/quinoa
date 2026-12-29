// The changes of the Dictionary list (STORE-21), each made on the entries as they
// are when it is applied, which another tab may have changed (STORE-22). A change
// of an entry that is gone does nothing, so that a removal wins, and one made again
// on its own result changes nothing more.
import type { DictionaryListEntry } from "../records.ts";
import { inOrder } from "./in-order.ts";

/** The entries in the order of the Tabs. */
export type Entries = readonly DictionaryListEntry[];

/** One change of the entries. */
export type EntriesChange = (entries: Entries) => Entries;

/** `entries` with these changes made on them in order. */
export const applied = (
  changes: readonly EntriesChange[],
  entries: Entries,
): Entries => changes.reduce((before, change) => change(before), entries);

/** Whether both say the same of the same dictionaries in the same order. */
export const isSameEntries = (one: Entries, other: Entries): boolean =>
  one.length === other.length &&
  one.every((entry, at) => {
    const { id, enabled, damaged } = other[at]!;
    return (
      entry.id === id && entry.enabled === enabled && entry.damaged === damaged
    );
  });

/**
 * Adds an entry, enabled and undamaged, at the end for an imported dictionary that
 * has none: one just imported, or a stored one whose entry was never written.
 */
export const imported =
  (id: string): EntriesChange =>
  (entries) =>
    entries.some((entry) => entry.id === id)
      ? entries
      : [...entries, { id, enabled: true, damaged: false }];

/**
 * Keeps whether a dictionary is enabled (DICT-25): `ids` are its own and those of
 * what it has replaced, as nobody knows which of them has the entry by then.
 */
export const enabledAs =
  (ids: readonly string[], enabled: boolean): EntriesChange =>
  (entries) =>
    entries.map((entry) =>
      ids.includes(entry.id) ? { ...entry, enabled } : entry,
    );

/** Keeps in the same way that a lookup has found a dictionary damaged (DICT-20). */
export const foundDamaged =
  (ids: readonly string[]): EntriesChange =>
  (entries) =>
    entries.map((entry) =>
      ids.includes(entry.id) ? { ...entry, damaged: true } : entry,
    );

/**
 * Gives the entries of these dictionaries this order among themselves (DICT-25);
 * every other one keeps its place.
 */
export const ordered =
  (ids: readonly string[]): EntriesChange =>
  (entries) =>
    inOrder(entries, ids);

/** Takes away the entries of dictionaries that were removed (DICT-32). */
export const removed =
  (ids: readonly string[]): EntriesChange =>
  (entries) =>
    entries.filter(({ id }) => !ids.includes(id));

/**
 * Makes the first entry of the dictionaries `olders` that of `newer`, which
 * replaces them (DICT-31), undamaged, and takes away their other ones. The place
 * and the enablement stay, unless `newer` has a disabled entry already. When none
 * of them has an entry, `newer` gets one as a dictionary just imported does.
 */
export const replaced =
  (olders: readonly string[], newer: string): EntriesChange =>
  (entries) => {
    const older = entries.find(({ id }) => olders.includes(id));
    if (!older) return imported(newer)(entries);
    const own = entries.find(({ id }) => id === newer);
    const enabled = older.enabled && (own?.enabled ?? true);
    return entries.flatMap((entry) => {
      if (entry === older) return [{ id: newer, enabled, damaged: false }];
      return entry === own || olders.includes(entry.id) ? [] : [entry];
    });
  };
