// What earlier visits have left, as the list of the dictionaries takes it in.
import type { DictionaryEntries } from "./dictionary-entries.ts";
import {
  damagedRow,
  importedRow,
  type DictionaryList,
  type DictionaryRow,
} from "./dictionary-list.ts";
import type { DictionaryReplacements } from "./dictionary-replacements.ts";
import type {
  StoredDictionaries,
  StoredDictionary,
} from "./dictionary-store.ts";

/**
 * Lists what earlier visits have imported, also what is damaged by now, before
 * what was picked since, and returns the new list. Notes each imported one in
 * `known`, and brings the App settings up to date where a page ended too early.
 */
export function listStored(
  { dictionaries, damaged }: StoredDictionaries,
  {
    atStart,
    entries,
    list,
    replacements,
    known,
  }: {
    /** The entries of the App settings at the start of the visit. */
    atStart: Awaited<DictionaryEntries["atStart"]>;
    entries: DictionaryEntries;
    list: DictionaryList;
    replacements: DictionaryReplacements;
    known: Map<string, StoredDictionary>;
  },
): readonly DictionaryRow[] {
  const order = atStart.map(({ id }) => id);
  /**
   * The place among the entries; behind all of them without one, which such a
   * dictionary then gets there.
   */
  const placeOf = ({ id }: DictionaryRow) =>
    order.includes(id) ? order.indexOf(id) : order.length;
  /** Whether its entry says so; one without an entry gets an enabled one. */
  const isEnabled = (id: string) =>
    atStart.find((entry) => entry.id === id)?.enabled ?? true;
  const startList = [
    ...dictionaries.map((one) => importedRow(one, isEnabled(one.id))),
    ...damaged.map((one) => damagedRow(one, isEnabled(one.id))),
  ].toSorted((a, b) => placeOf(a) - placeOf(b));
  for (const one of dictionaries) known.set(one.id, one);
  let rows: readonly DictionaryRow[] = startList;
  // What is stored holds nothing that this visit has imported.
  for (const row of startList) {
    if (order.includes(row.id)) continue;
    const withEntry = rows.filter(({ id }) =>
      order.includes(replacements.entryOf(id)),
    );
    const older = replacements.sameAs(row.id, withEntry);
    if (older && row.state === "imported") {
      // A page that ended before the older one was deleted.
      rows = replacements.replace(rows, older, row);
    } else {
      // One that ended before the App settings were written (STORE-2).
      entries.imported(row.id);
    }
  }
  // What is listed by now was picked in this visit, so it stays at the end.
  rows = [...rows, ...list.get()];
  for (const row of list.get()) {
    const older = replacements.sameAs(row.id, rows);
    if (!older || row.state !== "imported") continue;
    // An import that ended already, and so has an entry behind all others.
    entries.removed(replacements.entryOf(row.id));
    rows = replacements.replace(rows, older, row);
    if (!row.enabled) {
      entries.setEnabled(replacements.entryOf(row.id), false);
    }
  }
  list.set(rows);
  return rows;
}
