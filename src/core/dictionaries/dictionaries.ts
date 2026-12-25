// The dictionaries of the user: their list, and the imports that add to it.
import {
  DICTIONARIES_UNAVAILABLE,
  UNEXPECTED_ERROR,
  type Report,
} from "../codes.ts";
import type { PickedFile } from "../file-access.ts";
import type { IdGenerator } from "../id-generator.ts";
import type { Notices } from "../notices.ts";
import { createValue, type Observable } from "../observable.ts";
import type { DictionaryEntry } from "../records.ts";
import type { Reporter } from "../reporter.ts";
import { createStoragePersistence } from "../storage-persistence.ts";
import type { StorageQuota } from "../storage-quota.ts";
import {
  ImportFailure,
  type ImportFailureReason,
} from "./dictionary-importer.ts";
import type { DictionaryStore, StoredDictionary } from "./dictionary-store.ts";
import { createImportQueue, type Import } from "./import-queue.ts";
import { lackOfSpace } from "./import-space.ts";
import {
  recognizeDictionaries,
  type RecognizedDictionary,
} from "./recognize-dictionaries.ts";

/** Why a dictionary was not imported. */
export type ImportFailedReport = Extract<
  Report,
  { code: "dict.import-failed" }
>;

/** One dictionary as the dictionary settings list it (DICT-25). */
export type DictionaryRow = {
  /** The same from the pick on, in every state and at every later visit. */
  readonly id: string;
  /**
   * The name the dictionary gives itself; the base name of its files while it is
   * imported, and after a failure that came before that name was read.
   */
  readonly name: string;
} & (
  | { readonly state: "imported" }
  /** Waiting for its turn, or running; `progress` is from 0 to 1. */
  | { readonly state: "importing"; readonly progress: number }
  /** It stays until the user dismisses it or picks its files again (DICT-8). */
  | { readonly state: "failed"; readonly failure: ImportFailedReport }
);

/** What the UI can follow about dictionaries. */
export interface DictionariesView {
  /** A picked dictionary comes last and keeps its place through every state. */
  readonly list: Observable<readonly DictionaryRow[]>;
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
export interface DictionariesController {
  readonly view: DictionariesView;
  /** Lets the user pick files and imports the dictionaries among them. */
  importPicked(): Promise<void>;
  /**
   * The same for the row of a failed import, which goes with its Notice once the
   * pick has a dictionary; does nothing for any other id.
   */
  pickAgain(id: string): Promise<void>;
  /**
   * Cancels the import with this id, queued or running, and takes away its row at
   * once; does nothing for any other id. It is no error (DICT-7).
   */
  cancelImport(id: string): void;
  /**
   * Takes away the row of a failed import with its Notice; does nothing for any
   * other id.
   */
  dismissFailed(id: string): void;
}

/** What the App settings keep about each imported dictionary (STORE-2). */
export interface DictionaryEntries {
  /**
   * The entries in the order of the Tabs, as soon as it is known what is stored.
   * It never rejects: when nothing can be read, none is stored.
   */
  readonly atStart: Promise<readonly DictionaryEntry[]>;
  /**
   * Adds an enabled entry at the end for an imported dictionary that has none:
   * one just imported, or a stored one whose entry was never written.
   */
  imported(id: string): void;
}

/** Shows the file dialog and hands the files to `use`. */
export type PickFiles = (
  use: (files: readonly PickedFile[]) => void | Promise<void>,
) => Promise<void>;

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
  const list = createValue<readonly DictionaryRow[]>([]);
  const unavailable = createValue(false);
  const persistence = createStoragePersistence({
    storageQuota,
    reporter,
    notices,
  });
  /** Puts `row` in the place of the one with its id. */
  const update = (row: DictionaryRow) =>
    list.set(list.get().map((one) => (one.id === row.id ? row : one)));
  /** Takes the row with this id out of the list. */
  const remove = (id: string) =>
    list.set(list.get().filter((row) => row.id !== id));

  /** Shows and reports that a dictionary was not imported (DICT-8). */
  const fail = (
    { id, name: baseName }: Import,
    reason: ImportFailureReason,
    cause?: ImportFailure,
  ) => {
    // The user knows the dictionary by its own name, if it was read (ERR-16).
    const name = cause?.dictionaryName ?? baseName;
    const failure: ImportFailedReport = {
      code: "dict.import-failed",
      params: { dictionary: id, name, reason },
    };
    update({ id, name, state: "failed", failure });
    reporter.report(failure, cause);
  };

  /** Whether there is a row of a failed import with this id. */
  const hasFailed = (id: string) =>
    list.get().some((row) => row.id === id && row.state === "failed");
  /** Takes away such a row, and the Notice about it (ERR-6). */
  const dismissFailed = (id: string) => {
    if (!hasFailed(id)) return;
    remove(id);
    notices.closeAll("dict.import-failed", { dictionary: id });
  };

  /** Lists what earlier visits have imported, before what was picked since. */
  const listStored = async (stored: readonly StoredDictionary[]) => {
    const order = (await entries.atStart).map(({ id }) => id);
    /**
     * The place among the entries; behind all of them without one, which such a
     * dictionary then gets there.
     */
    const placeOf = ({ id }: StoredDictionary) =>
      order.includes(id) ? order.indexOf(id) : order.length;
    const startList = stored
      .toSorted((a, b) => placeOf(a) - placeOf(b))
      .map(({ id, name }) => ({ id, name, state: "imported" }) as const);
    // A page that ended before the App settings were written left no entry
    // (STORE-2). What is stored holds nothing that this visit has imported.
    for (const { id } of startList) {
      if (!order.includes(id)) entries.imported(id);
    }
    // What is listed by now was picked in this visit, so it stays at the end.
    const picked = list.get();
    list.set([...startList, ...picked]);
  };

  /** Goes on without dictionaries, as the store did not open (STORE-19). */
  const becomeUnavailable = (cause: unknown) => {
    unavailable.set(true);
    queue.cancelAll();
    list.set([]);
    notices.closeAll("dict.import-failed");
    reporter.report(DICTIONARIES_UNAVAILABLE, cause);
  };

  /**
   * Whether the store has a dictionary. The list cannot tell, as it waits for the
   * App settings too.
   */
  let anyStored = false;
  const queue = createImportQueue({
    store,
    // The App settings are not waited for.
    opened: store.open().then((stored) => {
      anyStored = stored.length > 0;
      void listStored(stored);
    }, becomeUnavailable),
    // Only the first dictionary is a reason to ask (STORE-17).
    beforePick: async () => {
      if (!anyStored) await persistence.askBeforeImport();
    },
    events: {
      progress({ id, name }, progress) {
        update({ id, name, state: "importing", progress });
      },
      imported({ id }, { name }) {
        anyStored = true;
        entries.imported(id);
        update({ id, name, state: "imported" });
      },
      failed(one, cause) {
        if (cause instanceof ImportFailure) {
          fail(one, cause.reason, cause);
          return;
        }
        // A bug, about which the row could tell the user nothing (ERR-14).
        remove(one.id);
        reporter.report(UNEXPECTED_ERROR, cause);
      },
    },
  });

  /** Gives every dictionary of a pick its row and begins to import them. */
  const start = (dictionaries: readonly RecognizedDictionary[]) => {
    const imports = dictionaries.map((found) => ({
      ...found,
      id: idGenerator.newId(),
    }));
    list.set([
      ...list.get(),
      ...imports.map(
        ({ id, name }) =>
          ({ id, name, state: "importing", progress: 0 }) as const,
      ),
    ]);
    queue.add(imports.filter(({ complete }) => complete));
    for (const one of imports) if (!one.complete) fail(one, "incomplete");
  };

  /**
   * Imports the dictionaries among the files of a pick, which take the place of
   * the failed one with the id `failed`, if it is given.
   */
  const accept = async (files: readonly PickedFile[], failed?: string) => {
    // It may have become so while the dialog was open.
    if (unavailable.get()) return;
    const { dictionaries, others } = recognizeDictionaries(files);
    if (others.length > 0) {
      const names = others.map(({ name }) => name);
      reporter.report({ code: "open.files-ignored", params: { names } });
    }
    if (dictionaries.length === 0) return;
    const lack = lackOfSpace(dictionaries, await storageQuota.estimate());
    // It may have become so while the browser answered.
    if (unavailable.get()) return;
    if (lack) {
      reporter.report(lack);
      return;
    }
    if (failed) dismissFailed(failed);
    start(dictionaries);
  };

  return {
    view: { list, unavailable, storageNotPersisted: persistence.refused },
    // No await before the dialog: a browser shows it only during a user gesture.
    async importPicked() {
      if (!unavailable.get()) await pickFiles((files) => accept(files));
    },
    async pickAgain(id) {
      if (hasFailed(id)) await pickFiles((files) => accept(files, id));
    },
    cancelImport(id) {
      if (queue.cancel(id)) remove(id);
    },
    dismissFailed,
  };
}
