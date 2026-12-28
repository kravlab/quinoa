// Imported dictionaries that take the place of others (DICT-31).
import type { DictionaryEntries } from "./dictionary-entries.ts";
import { isSameDictionary } from "./dictionary-formats.ts";
import type {
  DictionaryRow,
  ImportedRow,
  StoredRow,
} from "./dictionary-list.ts";
import type { DictionaryStore, StoredDictionary } from "./dictionary-store.ts";

/** What dictionaries replace, from their rows to their files and entries. */
export interface DictionaryReplacements {
  /** The row among `rows` of another import of the dictionary `id`, if any. */
  sameAs(id: string, rows: readonly DictionaryRow[]): ImportedRow | undefined;
  /**
   * `rows` with `newer` in the place of `older`, as enabled as that is, unless the
   * user has disabled `newer` already; the dictionary of `older` is known no more.
   * Its file and its entry stay until `finish` is called for `newer`.
   */
  replace(
    rows: readonly DictionaryRow[],
    older: StoredRow,
    newer: ImportedRow,
  ): readonly DictionaryRow[];
  /**
   * Whose entry in the App settings is that of the dictionary `id`: its own, or
   * that of the one it has replaced as long as `finish` has not succeeded.
   */
  entryOf(id: string): string;
  /**
   * Whether a listed dictionary has replaced the dictionary `id`, whose file only
   * `finish` may delete, as the order of the deletions matters there.
   */
  isReplaced(id: string): boolean;
  /**
   * Deletes what the dictionary `id` has replaced, and gives it the entry of that.
   * Rejects when a file cannot be deleted; does nothing when there is none.
   */
  finish(id: string): Promise<void>;
}

/** The replacements among the dictionaries in `store`. */
export function createDictionaryReplacements({
  store,
  entries,
  known,
}: {
  store: DictionaryStore;
  entries: DictionaryEntries;
  /** What the store has told of each listed dictionary, by their ids. */
  known: Map<string, StoredDictionary>;
}): DictionaryReplacements {
  /**
   * What a listed dictionary has replaced as long as the files may be there: their
   * ids by its own, oldest first. The oldest one still has the entry.
   */
  const replaced = new Map<string, readonly string[]>();

  return {
    sameAs(id, rows) {
      const one = known.get(id);
      return rows
        .filter((row) => row.state === "imported")
        .find((row) => {
          const other = known.get(row.id);
          return one && other && row.id !== id && isSameDictionary(one, other);
        });
    },
    replace(rows, older, newer) {
      known.delete(older.id);
      replaced.set(newer.id, [
        ...(replaced.get(older.id) ?? []),
        older.id,
        ...(replaced.get(newer.id) ?? []),
      ]);
      replaced.delete(older.id);
      return rows.flatMap((row) => {
        if (row.id === newer.id) return [];
        if (row.id !== older.id) return [row];
        return [{ ...newer, enabled: older.enabled && newer.enabled }];
      });
    },
    entryOf: (id) => replaced.get(id)?.[0] ?? id,
    isReplaced: (id) =>
      Array.from(replaced.values()).some((older) => older.includes(id)),
    async finish(id) {
      // The files go first, that of the entry last. When the page closes before
      // that, the next start finds two imports of one dictionary, of which only the
      // older one has an entry, and finishes this. With the entry changed first, it
      // could not tell that the older one was replaced, and would list both.
      for (
        let older = replaced.get(id)?.at(-1);
        older !== undefined;
        older = replaced.get(id)?.at(-1)
      ) {
        await store.remove(older);
        const now = replaced.get(id);
        // Another call may have got ahead, or `id` itself was replaced meanwhile.
        if (now?.at(-1) !== older) continue;
        if (now.length > 1) {
          replaced.set(id, now.slice(0, -1));
        } else {
          replaced.delete(id);
          entries.replaced(older, id);
        }
      }
    },
  };
}
