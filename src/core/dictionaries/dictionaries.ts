// The dictionaries of the user: their list, and what is stored of them.
import { DICTIONARIES_UNAVAILABLE, UNEXPECTED_ERROR } from "../codes.ts";
import type { IdGenerator } from "../id-generator.ts";
import type { Notices } from "../notices.ts";
import { createValue, type Observable } from "../observable.ts";
import type { Reporter } from "../reporter.ts";
import type { StoragePersistence } from "../storage-persistence.ts";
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
import { listStored } from "./list-stored.ts";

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

/** The dictionaries, with what the commands and the Translation sources need. */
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
   * Tab, its Notice and its running lookups go at once, then its file and its
   * entry. Rejects when the file cannot be deleted; the row stays away in this
   * visit then. Does nothing for any other id.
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
  persistence,
  idGenerator,
  reporter,
  notices,
}: {
  store: DictionaryStore;
  entries: DictionaryEntries;
  pickFiles: PickFiles;
  storageQuota: StorageQuota;
  persistence: StoragePersistence;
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
  /** Reports that a file could not be deleted (ERR-14). */
  const reportUnexpected = (cause: unknown) =>
    reporter.report(UNEXPECTED_ERROR, cause);
  /**
   * Deletes what the dictionary `id` has replaced, if it has (DICT-31). When that
   * fails, the next start does it.
   */
  const finishReplacing = (id: string) =>
    replacements.finish(id).catch(reportUnexpected);

  /**
   * Resolves once the list has what earlier visits have left. Set before the first
   * import begins, which waits for the store to open.
   */
  let storedListed = Promise.resolve();
  /**
   * Deletes those of `others`, the other imports of a dictionary just imported, that
   * only another tab lists (DICT-31); their places and enablement are not taken
   * over. When that fails or the page closes before it, the next start finds their
   * files without entries, takes them for the newer ones and keeps one of them.
   */
  const removeUnlisted = async (others: readonly string[]) => {
    await storedListed;
    const unlisted = others.filter(
      (id) => !list.find(id) && !replacements.isReplaced(id),
    );
    // Each on its own, so that one that fails keeps no other.
    for (const id of unlisted) store.remove(id).catch(reportUnexpected);
  };

  /** Closes the Notice about a dictionary that goes, if it has one (ERR-6). */
  const closeAbout = (dictionary: string) =>
    notices.closeAll("dict.hunspell-unusable", { dictionary });

  /** Gives what earlier visits have left its rows and Tabs. */
  const showStored = async (stored: StoredDictionaries) => {
    const atStart = await entries.atStart;
    const rows = listStored(stored, {
      atStart,
      entries,
      list,
      replacements,
      known,
    });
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
        storedListed = showStored(stored);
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
    // The failure is for the log only, and the other imports go now, so nothing that
    // is kept has them.
    onImported({ formsFailure, otherImports, ...dictionary }, insteadOf) {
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
        closeAbout(older.id);
      } else {
        entries.imported(id);
        update(row);
      }
      updateEnabled();
      void finishReplacing(id);
      void removeUnlisted(otherImports);
      if (row.withoutForms) reporter.report(row.withoutForms, formsFailure);
    },
    pickFiles,
    storageQuota,
    persistence,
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
      storageNotPersisted: persistence.refused,
    },
    enabled,
    setEnabled(id, isEnabled) {
      const row = list.find(id);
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
      const row = list.find(id);
      if (!row || !isStored(row)) return;
      list.remove(id);
      known.delete(id);
      closeAbout(id);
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
      const row = list.find(id);
      if (row?.state !== "imported" || row.damaged) return;
      const damaged = damagedReport(id, row.name);
      update({ ...row, damaged });
      reporter.report(damaged, cause);
    },
  };
}
