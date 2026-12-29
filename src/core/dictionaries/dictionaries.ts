// The dictionaries of the user: their list, and what is stored of them.
import type { Clock } from "../clock.ts";
import { DICTIONARIES_UNAVAILABLE, UNEXPECTED_ERROR } from "../codes.ts";
import type { IdGenerator } from "../id-generator.ts";
import type { Notices } from "../notices.ts";
import { createValue, type Observable } from "../observable.ts";
import type { OtherTabs } from "../other-tabs.ts";
import type { Reporter } from "../reporter.ts";
import type { Saving } from "../saving.ts";
import type { StoragePersistence } from "../storage-persistence.ts";
import type { StorageQuota } from "../storage-quota.ts";
import { createDamageMarks } from "./damage-marks.ts";
import { enabledAs, foundDamaged } from "./dictionary-entries.ts";
import {
  createDictionaryImports,
  type ImportControls,
  type PickFiles,
} from "./dictionary-imports.ts";
import { isStored, type DictionaryRow } from "./dictionary-list.ts";
import type {
  DictionaryStore,
  LookupFailure,
  StoredDictionaries,
} from "./dictionary-store.ts";
import { createListReading } from "./list-reading.ts";
import { createListedDictionaries } from "./listed-dictionaries.ts";
import { createSavedDictionaryList } from "./saved-dictionary-list.ts";
import type { EnabledDictionaries } from "./shown-list.ts";
import { createTabExchange } from "./tab-exchange.ts";

/** What the UI can follow about dictionaries. */
export interface DictionariesView {
  /**
   * A picked dictionary comes last and keeps its place through every state, unless
   * it replaces another one in the end, whose place it takes then (DICT-31). An
   * import of another tab is listed in the same way while it waits or runs (DICT-33).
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
  /** What is searched; told at once when a command or an import changes it. */
  readonly enabled: Observable<EnabledDictionaries>;
  /**
   * Cancels an import of this tab, or has another tab cancel its own (DICT-33), whose
   * row goes once that is done; does nothing for any other id.
   */
  cancelImport(id: string): void;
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
   * entry. Rejects when the file cannot be deleted; the row is back in its place
   * then, with its Tab. Does nothing for any other id.
   */
  remove(id: string): Promise<void>;
  /**
   * Marks and reports that a lookup found this imported dictionary damaged, which
   * is done once in a visit (DICT-20); does nothing for any other id.
   */
  foundDamaged(id: string, cause: LookupFailure): void;
  /**
   * Takes over what other tabs have changed (STORE-23) and gives whether all could be
   * read. It never rejects: what cannot be read stays as it is, which is only logged.
   */
  readAgain(): Promise<boolean>;
}

/** The dictionaries that `store` keeps. */
export function createDictionaries({
  store,
  saving,
  otherTabs,
  clock,
  pickFiles,
  storageQuota,
  persistence,
  idGenerator,
  reporter,
  notices,
}: {
  store: DictionaryStore;
  saving: Saving;
  otherTabs: OtherTabs;
  clock: Clock;
  pickFiles: PickFiles;
  storageQuota: StorageQuota;
  persistence: StoragePersistence;
  idGenerator: IdGenerator;
  reporter: Reporter;
  /** Where the Notices of `reporter` are, to close them. */
  notices: Notices;
}): DictionariesController {
  const storedKnown = createValue(false);
  const unavailable = createValue(false);
  /** Reports that a file could not be deleted (ERR-14). */
  const reportUnexpected = (cause: unknown) =>
    reporter.report(UNEXPECTED_ERROR, cause);

  const exchange = createTabExchange({
    otherTabs,
    ownImports: () => imports.unsettled(),
    cancelOwnImport: (id) => imports.controls.cancelImport(id),
    readAgain: () => readAgain(),
    onRowsChanged: () => listedDictionaries.update(),
  });
  const saved = createSavedDictionaryList({
    saving,
    clock,
    idGenerator,
    onWritten(isChangedByOthers) {
      exchange.tellChanged();
      if (isChangedByOthers) void readAgain();
    },
  });
  const listedDictionaries = createListedDictionaries({
    store,
    saved,
    importRows: () =>
      unavailable.get() ? [] : [...imports.rows(), ...exchange.importRows()],
    isUnfinished: (id) => imports.isUnfinished(id) || exchange.isUnfinished(id),
    isFoundDamaged: (id) => marks.isFound(id),
    // Its cause is gone (ERR-6).
    onGone: (dictionary) =>
      notices.closeAll("dict.hunspell-unusable", { dictionary }),
    onPoolChanged: exchange.tellChanged,
  });
  const { list } = listedDictionaries;
  const marks = createDamageMarks({
    list,
    reporter,
    mark: (id) => listedDictionaries.changeEntry(id, foundDamaged),
  });
  /**
   * Deletes what the dictionary `id` has replaced, if it has (DICT-31). When that
   * fails, the next start does it.
   */
  const finishReplacing = (id: string) =>
    listedDictionaries.finishReplacing(id).catch(reportUnexpected);

  /** Goes on without dictionaries, as the store did not open (STORE-19). */
  const becomeUnavailable = (cause: unknown) => {
    unavailable.set(true);
    imports.cancelAll();
    storedKnown.set(true);
    notices.closeAll("dict.import-failed");
    reporter.report(DICTIONARIES_UNAVAILABLE, cause);
  };
  /** What the store had when it opened; null when it did not. */
  const opened = store.open().then(
    (stored) => {
      marks.unopened(stored.damaged);
      return stored;
    },
    (cause: unknown) => {
      becomeUnavailable(cause);
      return null;
    },
  );
  /** Gives what earlier visits have left its rows and Tabs. */
  const start = async (stored: StoredDictionaries) => {
    await saved.atStart;
    const newer = listedDictionaries.start(stored);
    // Last, so that nobody takes them for missing before they have their Tabs.
    storedKnown.set(true);
    for (const id of newer) void finishReplacing(id);
  };
  /** Finishes what a page has begun that ended too early. */
  const repair = async () => {
    if (!listedDictionaries.needsRepair() || !(await readAgain())) return;
    for (const id of listedDictionaries.repair()) void finishReplacing(id);
  };
  /** Resolves once the list has what earlier visits have left. */
  const started = opened.then((stored) => stored && start(stored));
  const readAgain = createListReading({
    store,
    saved,
    started,
    isUnavailable: unavailable.get,
    onBegin: exchange.readingBegins,
    changes: listedDictionaries.changes,
    takeOver(stored) {
      marks.unopened(stored.damaged);
      listedDictionaries.takeOver(stored);
    },
    reporter,
  });
  void started.then(repair);

  const imports = createDictionaryImports({
    store,
    // The Dictionary list is not waited for.
    hasStored: opened.then((stored) => !!stored?.dictionaries.length),
    isUnavailable: unavailable.get,
    isDamaged: (id) => {
      const row = list.find(id);
      return !!row && "damaged" in row && !!row.damaged;
    },
    onChanged: listedDictionaries.update,
    onUnsettledChanged: exchange.tellImports,
    // The failure is for the log only, and the other imports go now, so nothing that
    // is kept has them.
    onImported({ formsFailure, otherImports, ...dictionary }, insteadOf) {
      const { id } = dictionary;
      // Nobody knows which dictionary a damaged one was, but the user has picked this
      // one for it.
      const picked = list
        .get()
        .filter((one) => one.state === "damaged" && one.id === insteadOf)
        .map((one) => one.id);
      listedDictionaries.imported(dictionary, [...otherImports, ...picked]);
      // Nothing is deleted before it is known what is stored.
      if (storedKnown.get()) void finishReplacing(id);
      const row = list.find(id);
      if (row?.state === "imported" && row.withoutForms) {
        reporter.report(row.withoutForms, formsFailure);
      }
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
    enabled: listedDictionaries.enabled,
    cancelImport(id) {
      imports.controls.cancelImport(id);
      exchange.cancelImport(id);
    },
    setEnabled(id, isEnabled) {
      const row = list.find(id);
      if (row?.state !== "imported" || row.enabled === isEnabled) return;
      listedDictionaries.changeEntry(id, (ids) => enabledAs(ids, isEnabled));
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
      listedDictionaries.order(after);
    },
    async remove(id) {
      const row = list.find(id);
      if (!row || !isStored(row)) return;
      await listedDictionaries.remove(id, started);
    },
    foundDamaged: marks.found,
    readAgain,
  };
}
