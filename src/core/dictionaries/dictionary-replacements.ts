// The dictionaries that an import has replaced, until their files and their entry are
// gone (DICT-31).
import {
  replaced as replacedBy,
  type Entries,
  type EntriesChange,
} from "./dictionary-entries.ts";

/** The replacements that this tab has to finish. */
export interface DictionaryReplacements {
  /** The ids of the older dictionaries by that of the one that has replaced them. */
  all(): ReadonlyMap<string, readonly string[]>;
  /**
   * Notes that the dictionary `newer` has replaced `olders`, with all that they have
   * replaced themselves. Their files and their entry stay until `finish`.
   */
  add(newer: string, olders: readonly string[]): void;
  /** Forgets those whose newer dictionary is none of `ids`, as after a removal. */
  keepOnly(ids: readonly string[]): void;
  /**
   * Deletes the files of what the dictionary `id` has replaced, then gives it the
   * entry of that. Rejects when a file cannot be deleted; does nothing when it has
   * replaced none, or not any more.
   */
  finish(id: string): Promise<void>;
}

/** The replacements of this visit; there is none yet. */
export function createDictionaryReplacements({
  deleteFile,
  entries,
  change,
  isFoundDamaged,
}: {
  /** Deletes the file of a dictionary, also of one that has none any more. */
  deleteFile: (id: string) => Promise<void>;
  /** The entries as this tab knows them now. */
  entries: () => Entries;
  /** Changes the entries once the last file of a replacement has gone. */
  change: (change: EntriesChange) => void;
  /** Whether a lookup of this tab has found this dictionary damaged. */
  isFoundDamaged: (id: string) => boolean;
}): DictionaryReplacements {
  const replaced = new Map<string, readonly string[]>();
  /** Those among them whose files this tab has deleted. */
  const deleted = new Set<string>();

  /**
   * The next one whose file is to go for `id`. The files go first, that of the entry
   * last, then the entry changes. When the page closes before that, the next start
   * finds two imports of one dictionary, of which only the older one has an entry,
   * and finishes this. With the entry changed first, it would take the older one for
   * the newer one, and delete the later import.
   */
  const nextOf = (id: string): string | undefined => {
    const order = entries().map((entry) => entry.id);
    /** Its place among the entries; behind all of them without one. */
    const placeOf = (older: string) =>
      order.includes(older) ? order.indexOf(older) : order.length;
    return replaced
      .get(id)
      ?.filter((older) => !deleted.has(older))
      .toSorted((a, b) => placeOf(b) - placeOf(a))[0];
  };

  return {
    all: () => replaced,
    add(newer, olders) {
      const all = olders.flatMap((older) => [
        ...(replaced.get(older) ?? []),
        older,
      ]);
      for (const older of olders) replaced.delete(older);
      replaced.set(newer, Array.from(new Set(all)));
    },
    keepOnly(ids) {
      for (const newer of replaced.keys()) {
        if (!ids.includes(newer)) replaced.delete(newer);
      }
    },
    async finish(id) {
      // Asked for again each time, as another import may have replaced `id` meanwhile,
      // or another call may have got ahead.
      for (let older = nextOf(id); older !== undefined; older = nextOf(id)) {
        await deleteFile(older);
        deleted.add(older);
      }
      const olders = replaced.get(id);
      if (!olders) return;
      replaced.delete(id);
      // A lookup may have found it damaged while the older files were still there.
      change(replacedBy(olders, id, isFoundDamaged(id)));
    },
  };
}
