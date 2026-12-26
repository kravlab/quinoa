// The dictionaries of the user: their list, and what is stored of them.
import { DICTIONARIES_UNAVAILABLE, UNEXPECTED_ERROR } from "../codes.ts";
import type { IdGenerator } from "../id-generator.ts";
import type { Notices } from "../notices.ts";
import { createValue, type Observable } from "../observable.ts";
import type { Reporter } from "../reporter.ts";
import type { StorageQuota } from "../storage-quota.ts";
import type { DictionaryEntries } from "./dictionary-entries.ts";
import {
  createDictionaryImports,
  type ImportControls,
  type PickFiles,
} from "./dictionary-imports.ts";
import {
  createDictionaryList,
  damagedReport,
  damagedRow,
  importedRow,
  isStored,
  type DictionaryRow,
} from "./dictionary-list.ts";
import { createDictionaryReplacements } from "./dictionary-replacements.ts";
import type {
  DictionaryStore,
  LookupFailure,
  StoredDictionaries,
  StoredDictionary,
} from "./dictionary-store.ts";
import { inOrder } from "./in-order.ts";

/** What the UI can follow about dictionaries. */
export interface DictionariesView {
  /**
   * A picked dictionary comes last and keeps its place through every state, unless
   * it replaces another one in the end, whose place it takes then (DICT-31).
   */
  readonly list: Observable<readonly DictionaryRow[]>;
  /**
   * Whether it is known which dictionaries earlier visits have left. It becomes
   * true once in a visit, when they are in the list and enabled, or when the store
   * turned out to be unavailable; until then an empty list says nothing about them.
   */
  readonly storedKnown: Observable<boolean>;
  /**
   * Whether there are no dictionaries in this visit because their store did not
   * open (STORE-19): the list stays empty then, and nothing can be imported.
   */
  readonly unavailable: Observable<boolean>;
  /**
   * Whether the browser may delete the dictionaries, as it refused to keep them
   * (STORE-18); false while no answer is known.
   */
  readonly storageNotPersisted: Observable<boolean>;
}

/** The dictionaries together with what only the commands may do. */
export interface DictionariesController extends ImportControls {
  readonly view: DictionariesView;
  /** The imported dictionaries that are enabled, in the order of their Tabs. */
  readonly enabled: Observable<readonly StoredDictionary[]>;
  /**
   * Has this imported dictionary searched from now on, or not any more (DICT-25);
   * does nothing for any other id.
   */
  setEnabled(id: string, isEnabled: boolean): void;
  /**
   * Moves this imported dictionary, which may be damaged, to `place`, which counts
   * from 0 among such ones, or to the nearest place there is (DICT-25). The rows
   * of imports keep their places in the list. Does nothing for any other id.
   */
  move(id: string, place: number): void;
  /**
   * Removes this imported dictionary, which may be damaged (DICT-32): its row, its
   * Tab and its running lookups go at once, then its file and its entry. Rejects
   * when the file cannot be deleted; the row stays away in this visit then. Does
   * nothing for any other id.
   */
  remove(id: string): Promise<void>;
  /**
   * Marks and reports that a lookup found this imported dictionary damaged, which
   * is done once in a visit (DICT-20); does nothing for any other id.
   */
  foundDamaged(id: string, cause: LookupFailure): void;
}

/** The dictionaries that `store` keeps. */
export function createDictionaries({
  store,
  entries,
  pickFiles,
  storageQuota,
  idGenerator,
  reporter,
  notices,
}: {
  store: DictionaryStore;
  entries: DictionaryEntries;
  pickFiles: PickFiles;
  storageQuota: StorageQuota;
  idGenerator: IdGenerator;
  reporter: Reporter;
  /** Where the Notices of `reporter` are, to close them. */
  notices: Notices;
}): DictionariesController {
  const list = createDictionaryList();
  const storedKnown = createValue(false);
  const unavailable = createValue(false);
  const { update } = list;
  const enabled = createValue<readonly StoredDictionary[]>([]);
  /** What the store has told of each imported dictionary, by their ids. */
  const known = new Map<string, StoredDictionary>();
  /** Makes `enabled` follow the list; call it when a row that counts changes. */
  const updateEnabled = () =>
    enabled.set(
      list
        .get()
        .filter((row) => row.state === "imported" && row.enabled)
        .flatMap(({ id }) => known.get(id) ?? []),
    );
  const replacements = createDictionaryReplacements({ store, entries, known });
  /**
   * Deletes what the dictionary `id` has replaced, if it has (DICT-31). When that
   * fails, the next start does it.
   */
  const finishReplacing = (id: string) =>
    replacements
      .finish(id)
      .catch((cause: unknown) => reporter.report(UNEXPECTED_ERROR, cause));

  /**
   * Lists what earlier visits have imported, also what is damaged by now, before
   * what was picked since.
   */
  const listStored = async ({ dictionaries, damaged }: StoredDictionaries) => {
    const atStart = await entries.atStart;
    const order = atStart.map(({ id }) => id);
    /**
     * The place among the entries; behind all of them without one, which such a
     * dictionary then gets there.
     */
    const placeOf = ({ id }: DictionaryRow) =>
      order.includes(id) ? order.indexOf(id) : order.length;
    // One without an entry gets an enabled one.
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
    updateEnabled();
    // Last, so that nobody takes them for missing before they have their Tabs.
    storedKnown.set(true);
    for (const { id } of rows) void finishReplacing(id);
  };

  /** Goes on without dictionaries, as the store did not open (STORE-19). */
  const becomeUnavailable = (cause: unknown) => {
    unavailable.set(true);
    imports.cancelAll();
    list.set([]);
    storedKnown.set(true);
    notices.closeAll("dict.import-failed");
    reporter.report(DICTIONARIES_UNAVAILABLE, cause);
  };

  const imports = createDictionaryImports({
    store,
    // The App settings are not waited for.
    hasStored: store.open().then(
      (stored) => {
        void listStored(stored);
        for (const { id, cause } of stored.damaged) {
          reporter.report(damagedReport(id, null), cause);
        }
        return stored.dictionaries.length > 0;
      },
      (cause: unknown) => {
        becomeUnavailable(cause);
        return false;
      },
    ),
    isUnavailable: unavailable.get,
    list,
    onImported(dictionary, insteadOf) {
      const { id } = dictionary;
      const row = importedRow(dictionary, true);
      known.set(id, dictionary);
      const older =
        replacements.sameAs(id, list.get()) ??
        // Nobody knows which dictionary that was, but the user has picked this one
        // for it.
        list
          .get()
          .filter((one) => one.state === "damaged")
          .find((one) => one.id === insteadOf);
      if (older) {
        list.set(replacements.replace(list.get(), older, row));
      } else {
        entries.imported(id);
        update(row);
      }
      updateEnabled();
      void finishReplacing(id);
    },
    pickFiles,
    storageQuota,
    idGenerator,
    reporter,
    notices,
  });

  return {
    ...imports.controls,
    view: {
      list,
      storedKnown,
      unavailable,
      storageNotPersisted: imports.storageNotPersisted,
    },
    enabled,
    setEnabled(id, isEnabled) {
      const row = list.get().find((one) => one.id === id);
      if (row?.state !== "imported" || row.enabled === isEnabled) return;
      update({ ...row, enabled: isEnabled });
      updateEnabled();
      entries.setEnabled(replacements.entryOf(id), isEnabled);
    },
    move(id, place) {
      const before = list
        .get()
        .filter(isStored)
        .map((row) => row.id);
      if (!before.includes(id)) return;
      const after = before.filter((one) => one !== id);
      // A place behind the end is the end for `splice`, but a negative one counts
      // from there.
      after.splice(Math.max(0, place), 0, id);
      if (after.every((one, at) => one === before[at])) return;
      list.set(inOrder(list.get(), after));
      updateEnabled();
      entries.order(after.map(replacements.entryOf));
    },
    async remove(id) {
      if (!list.get().some((row) => row.id === id && isStored(row))) return;
      list.remove(id);
      known.delete(id);
      // Before the file goes: this cancels the lookups in it.
      updateEnabled();
      // What it has replaced would come back in its place.
      await replacements.finish(id);
      // The file goes first. When that fails or the page closes meanwhile, a later
      // visit has the dictionary in its place and as enabled as it was, or only an
      // entry too many. A file without its entry would come back last and enabled.
      await store.remove(id);
      entries.removed(id);
    },
    foundDamaged(id, cause) {
      const row = list.get().find((one) => one.id === id);
      if (row?.state !== "imported" || row.damaged) return;
      const damaged = damagedReport(id, row.name);
      update({ ...row, damaged });
      reporter.report(damaged, cause);
    },
  };
}
