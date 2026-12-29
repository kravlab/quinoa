// The imports of the files that the user picks: from the pick on until a dictionary
// is in the store, or its row says why it is not (DICT-7, DICT-8, DICT-26).
import { UNEXPECTED_ERROR } from "../codes.ts";
import type { PickedFile } from "../file-access.ts";
import type { IdGenerator } from "../id-generator.ts";
import type { Notices } from "../notices.ts";
import type { SharedImport } from "../other-tabs.ts";
import type { Reporter } from "../reporter.ts";
import type { StoragePersistence } from "../storage-persistence.ts";
import type { StorageQuota } from "../storage-quota.ts";
import {
  ImportFailure,
  type ImportFailureReason,
} from "./dictionary-importer.ts";
import type { ImportFailedReport, ImportRow } from "./dictionary-list.ts";
import type {
  DictionaryStore,
  HunspellPair,
  ImportedDictionary,
} from "./dictionary-store.ts";
import { createImportQueue, type Import } from "./import-queue.ts";
import { lackOfSpace } from "./import-space.ts";
import {
  recognizeDictionaries,
  type RecognizedDictionary,
} from "./recognize-dictionaries.ts";

/** Shows the file dialog and hands the files to `use`. */
export type PickFiles = (
  use: (files: readonly PickedFile[]) => void | Promise<void>,
) => Promise<void>;

/** What the commands may do about imports. */
export interface ImportControls {
  /** Lets the user pick files and imports the dictionaries among them. */
  importPicked(): Promise<void>;
  /**
   * The same for the row of a failed import, which goes with its Notice once the
   * pick has a dictionary, and for that of a damaged dictionary, which stays until
   * an import has replaced it (DICT-31); does nothing for any other id.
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

/** The imports as the owner of the list sees them. */
export interface DictionaryImports {
  readonly controls: ImportControls;
  /** The rows of the imports that wait, run or have failed, oldest first. */
  rows(): readonly ImportRow[];
  /**
   * Whether this is the id of an import of this tab that has not succeeded, also of a
   * cancelled one, which may still be ending.
   */
  isUnfinished(id: string): boolean;
  /**
   * The imports that wait or run, as the other tabs are to list them (DICT-33): also a
   * cancelled one, which has no row any more, until the store has let go of it.
   */
  unsettled(): readonly SharedImport[];
  /** Ends every import and drops all rows, as there is no store for them. */
  cancelAll(): void;
}

/** The imports into `store`. */
export function createDictionaryImports({
  store,
  hasStored,
  isUnavailable,
  isDamaged,
  onChanged,
  onUnsettledChanged,
  onImported,
  pickFiles,
  storageQuota,
  persistence,
  idGenerator,
  reporter,
  notices,
}: {
  store: DictionaryStore;
  /**
   * Whether the store had a dictionary when it was opened, which the first import
   * waits for; it never rejects.
   */
  hasStored: Promise<boolean>;
  /** Whether nothing can be imported now (STORE-19). */
  isUnavailable: () => boolean;
  /** Whether this dictionary is listed as damaged. */
  isDamaged: (id: string) => boolean;
  /** Told when the rows have changed, but not of an import that has succeeded. */
  onChanged: () => void;
  /** Told when what `unsettled` gives has changed. */
  onUnsettledChanged: () => void;
  /**
   * Told of every dictionary that the store has got; its row has gone just now.
   * `insteadOf` is the id of the row whose files were picked again, when the pick
   * had this dictionary only.
   */
  onImported: (dictionary: ImportedDictionary, insteadOf?: string) => void;
  pickFiles: PickFiles;
  storageQuota: StorageQuota;
  /** Asked before the first import (STORE-17). */
  persistence: Pick<StoragePersistence, "askBeforeImport">;
  idGenerator: IdGenerator;
  reporter: Reporter;
  /** Where the Notices of `reporter` are, to close them. */
  notices: Notices;
}): DictionaryImports {
  let rows: readonly ImportRow[] = [];
  /** The ids of all imports that have not succeeded. */
  const unfinished = new Set<string>();
  /** The row with this id, if any. */
  const find = (id: string) => rows.find((row) => row.id === id);
  /** Makes these the rows and tells of it. */
  const setRows = (next: readonly ImportRow[]) => {
    rows = next;
    onChanged();
  };
  /** Puts `row` in the place of the one with its id. */
  const update = (row: ImportRow) =>
    setRows(rows.map((one) => (one.id === row.id ? row : one)));
  /** The rows without the one with this id. */
  const without = (id: string) => rows.filter((row) => row.id !== id);
  /** Takes the row with this id away. */
  const remove = (id: string) => setRows(without(id));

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
  const hasFailed = (id: string) => find(id)?.state === "failed";
  /** Takes away such a row, and the Notice about it (ERR-6). */
  const dismissFailed = (id: string) => {
    if (!hasFailed(id)) return;
    remove(id);
    notices.closeAll("dict.import-failed", { dictionary: id });
  };

  /**
   * Whether the store has had a dictionary. The list cannot tell, as it waits for
   * the stored Dictionary list too.
   */
  let anyStored = false;
  /** For which row the only dictionary of a pick was picked, by its id. */
  const pickedAgain = new Map<string, string>();
  const queue = createImportQueue({
    store,
    opened: hasStored.then((stored) => {
      anyStored = stored;
    }),
    // Only the first dictionary is a reason to ask (STORE-17).
    beforePick: async () => {
      if (!anyStored) await persistence.askBeforeImport();
    },
    events: {
      unsettledChanged: onUnsettledChanged,
      progress({ id, name }, progress) {
        update({ id, name, state: "importing", progress });
      },
      imported(_, dictionary) {
        anyStored = true;
        unfinished.delete(dictionary.id);
        rows = without(dictionary.id);
        onImported(dictionary, pickedAgain.get(dictionary.id));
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
  const start = (
    dictionaries: readonly RecognizedDictionary[],
    hunspell: HunspellPair | null,
    again?: string,
  ) => {
    const imports = dictionaries.map((found) => ({
      ...found,
      id: idGenerator.newId(),
      hunspell: hunspell ?? undefined,
    }));
    const [first, ...more] = imports;
    if (again && first && more.length === 0) {
      // An import that failed was picked for another row itself, perhaps.
      pickedAgain.set(first.id, pickedAgain.get(again) ?? again);
    }
    for (const { id } of imports) unfinished.add(id);
    setRows([
      ...rows,
      ...imports.map(
        ({ id, name }) =>
          ({ id, name, state: "importing", progress: 0 }) as const,
      ),
    ]);
    queue.add(imports.filter(({ complete }) => complete));
    for (const one of imports) if (!one.complete) fail(one, "incomplete");
  };

  /**
   * Imports the dictionaries among the files of a pick. `again` is the id of the
   * row that they were picked for, if any: it goes now when its import failed.
   */
  const accept = async (files: readonly PickedFile[], again?: string) => {
    // It may have become so while the dialog was open.
    if (isUnavailable()) return;
    const { dictionaries, hunspell, others } = recognizeDictionaries(files);
    if (others.length > 0) {
      const names = others.map(({ name }) => name);
      reporter.report({ code: "open.files-ignored", params: { names } });
    }
    if (dictionaries.length === 0) return;
    const space = await storageQuota.estimate();
    const lack = lackOfSpace(dictionaries, hunspell, space);
    // It may have become so while the browser answered.
    if (isUnavailable()) return;
    if (lack) {
      reporter.report(lack);
      return;
    }
    if (again) dismissFailed(again);
    start(dictionaries, hunspell, again);
  };

  return {
    controls: {
      // No await before the dialog: a browser shows it only during a user gesture.
      async importPicked() {
        if (!isUnavailable()) await pickFiles((files) => accept(files));
      },
      async pickAgain(id) {
        if (hasFailed(id) || isDamaged(id)) {
          await pickFiles((files) => accept(files, id));
        }
      },
      cancelImport(id) {
        if (queue.cancel(id)) remove(id);
      },
      dismissFailed,
    },
    rows: () => rows,
    isUnfinished: (id) => unfinished.has(id),
    unsettled: queue.unsettled,
    cancelAll() {
      queue.cancelAll();
      setRows([]);
    },
  };
}
