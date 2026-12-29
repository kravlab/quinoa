// What a test of the DictionaryStore contract is given. In a file of its own, so
// that no part of the contract imports the file that puts the parts together.
import { expect } from "vitest";
import type { PickedFile } from "../file-access.ts";
import {
  starDictFiles,
  type StarDictContents,
} from "../testing/stardict-files.ts";
import {
  LookupFailure,
  type DictionaryStore,
  type ImportedDictionary,
  type ImportJob,
  type ImportOptions,
  type StoredArticle,
  type StoredDictionary,
} from "./dictionary-store.ts";

/** A storage without dictionaries, with what the contract needs. */
export interface DictionaryStoreHarness {
  /**
   * Ends the store given before, as closing the page does, and gives a new one on
   * the same storage, which is not opened yet.
   */
  visit(): Promise<DictionaryStore>;
  /** A file as the FileAccess of the implementation picks it. */
  pickedFile(name: string, bytes: Uint8Array): PickedFile;
  /** Such a file that was deleted after the pick. */
  unreadableFile(name: string): Promise<PickedFile>;
  /**
   * Leaves the storage no room for a dictionary of 2 MiB, until the returned
   * function is called.
   */
  fillStorage(): Promise<() => Promise<void>>;
  /**
   * Makes the storage refuse the store given last, which is not open yet, until
   * the returned function is called.
   */
  makeUnavailable(): Promise<() => Promise<void>>;
  /**
   * Ends the store given last and damages this dictionary, so that no later store
   * can open it.
   */
  damage(id: string): Promise<void>;
  /**
   * Damages this dictionary, but so that only a search finds it, and gives a store
   * that is open and lists it.
   */
  damageForSearch(id: string): Promise<DictionaryStore>;
  /**
   * As `visit`, but gives an open store with a function that has it crash: at the
   * next search at the latest, and before an import that runs has ended. `onCrash`
   * is what its `open` is given.
   */
  visitAndCrash(onCrash?: (cause: unknown) => void): Promise<{
    readonly store: DictionaryStore;
    crash(): Promise<void>;
  }>;
  /**
   * As `visit`, but gives an open store with a function that has every later
   * removal fail, which leaves the file of the dictionary where it is.
   */
  visitAndFailRemovals(): Promise<{
    readonly store: DictionaryStore;
    failRemovals(): Promise<void>;
  }>;
  /** Frees and removes everything; called after every test. */
  dispose(): void | Promise<void>;
}

/** A storage without dictionaries that several tabs share. */
export interface TabsHarness extends DictionaryStoreHarness {
  /**
   * Gives one more store on the storage, as another tab has it, which is not
   * opened yet. Those given before go on; `visit` ends them all.
   */
  beside(): Promise<DictionaryStore>;
  /** Ends this store as closing its tab does, and resolves once the tab is gone. */
  leave(store: DictionaryStore): Promise<void>;
  /**
   * Starts an import on this open store that never ends by itself, and resolves
   * once it runs. Only `signal` can end it, or the end of a store.
   */
  startEndless(
    store: DictionaryStore,
    signal?: AbortSignal,
  ): Promise<RunningImport>;
}

/** An import that has told a progress. */
export interface RunningImport {
  readonly ended: Promise<unknown>;
}

/** Gives a harness that is disposed of when the test ends. */
export type StartHarness = () => Promise<DictionaryStoreHarness>;

/** An opened store of a new storage, with its harness. */
export interface OpenedStore {
  readonly harness: DictionaryStoreHarness;
  readonly store: DictionaryStore;
}

/** Gives such a store, whose harness is disposed of when the test ends. */
export type StartStore = () => Promise<OpenedStore>;

/** What the store tells of the dictionary of `starDictFiles` under this id. */
export const small = (id: string): StoredDictionary => ({
  id,
  name: "Small",
  format: "stardict",
  metadata: {
    version: "2.4.2",
    bookname: "Small",
    wordcount: "1",
    idxfilesize: "11",
    sametypesequence: "m",
  },
  keyNormalizerVersion: 1,
});

/** Gives a store that has one imported dictionary, "kept". */
export async function withKept(open: StartStore): Promise<OpenedStore> {
  const opened = await open();
  const files = await pickedFiles(opened.harness);
  await importStarDict(opened.store, "kept", files);
  return opened;
}

/**
 * Expects that nothing is left of an import "a" that did not succeed, in this
 * visit and in a later one, and that "kept" of `withKept` is as it was.
 */
export async function expectOnlyKept({
  harness,
  store,
}: OpenedStore): Promise<void> {
  await expect(findIn(store, "a", "primary", "ab")).rejects.toThrow();
  expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
  const later = await harness.visit();
  expect(await later.open()).toEqual({
    dictionaries: [small("kept")],
    damaged: [],
  });
  expect(await findIn(later, "kept", "primary", "ab")).toHaveLength(1);
}

/** Expects that a search says that the store has no dictionary with this id. */
export async function expectMissing(
  store: DictionaryStore,
  id: string,
): Promise<void> {
  const failure = await findIn(store, id, "primary", "ab").catch(
    (cause: unknown) => cause,
  );
  expect(failure).toBeInstanceOf(LookupFailure);
  expect(failure).toMatchObject({
    reason: "missing",
    message: expect.stringContaining(`There is no dictionary "${id}".`),
  });
}

/** The files of `starDictFiles` as the harness picks them. */
export function pickedFiles(
  harness: Pick<DictionaryStoreHarness, "pickedFile">,
  contents?: StarDictContents,
): Promise<PickedFile[]> {
  return Promise.all(
    starDictFiles(contents).map(async (file) =>
      harness.pickedFile(file.name, await file.read(0, file.size)),
    ),
  );
}

/** Imports the StarDict dictionary in `files`; by default nothing cancels it. */
export function importStarDict(
  store: DictionaryStore,
  id: string,
  files: readonly PickedFile[],
  options: Partial<ImportOptions> = {},
): Promise<ImportedDictionary> {
  return store.import(
    { id, format: "stardict", files },
    { signal: new AbortController().signal, onProgress() {}, ...options },
  );
}

/** Starts an import and resolves once it runs. */
export async function startImport(
  store: DictionaryStore,
  job: ImportJob,
  signal = new AbortController().signal,
): Promise<RunningImport> {
  let ended!: Promise<unknown>;
  await new Promise<void>((resolve) => {
    ended = store.import(job, { signal, onProgress: () => resolve() });
  });
  return { ended };
}

/** Searches the dictionary with this id; by default nothing cancels it. */
export function findIn(
  store: DictionaryStore,
  dictionary: string,
  by: "primary" | "secondary",
  key: string,
  signal: AbortSignal = new AbortController().signal,
): Promise<readonly StoredArticle[]> {
  return store.find(dictionary, by, key, signal);
}
