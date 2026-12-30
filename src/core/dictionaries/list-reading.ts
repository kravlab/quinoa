// Reading again what the dictionaries and their list are, as another tab may have
// changed both (STORE-23).
import { UNEXPECTED_ERROR } from "../codes.ts";
import type { Reporter } from "../reporter.ts";
import type {
  DictionaryStore,
  StoredDictionaries,
} from "./dictionary-store.ts";
import type { SavedDictionaryList } from "./saved-dictionary-list.ts";

/**
 * Gives what reads both again after `started` and hands the answer to `takeOver`. It
 * writes nothing, and a failure is only logged: what cannot be read stays as it is
 * (STORE-24). One reading runs at a time; one that is asked for meanwhile begins after
 * it, so that no change is missed, and is the same for all who ask for it. Each gives
 * whether both could be read.
 */
export function createListReading({
  store,
  saved,
  started,
  isUnavailable,
  onBegin,
  changes,
  takeOver,
  reporter,
}: {
  store: Pick<DictionaryStore, "list">;
  saved: Pick<SavedDictionaryList, "read">;
  /** Never rejects. */
  started: Promise<unknown>;
  /** Whether there are no dictionaries, so that nothing is read (STORE-19). */
  isUnavailable: () => boolean;
  /**
   * Told before each question to the store: its answer is not older than this. Gives the
   * ids of the imports that the store has to have ended before it answers.
   */
  onBegin: () => readonly string[];
  /** Counts the changes of the pool that this tab has made. */
  changes: () => number;
  /** Lists what the store holds, once the entries are what was read. */
  takeOver: (stored: StoredDictionaries) => void;
  reporter: Pick<Reporter, "logOnly">;
}): () => Promise<boolean> {
  /** Logs that something could not be read. */
  const logFailure = (cause: unknown) =>
    reporter.logOnly(UNEXPECTED_ERROR, cause);

  /** Reads both once, and again as long as this tab changes one of them meanwhile. */
  const read = async () => {
    if (isUnavailable()) return false;
    for (;;) {
      const before = changes();
      const endedImports = onBegin();
      // The entries first: every tab changes the files before the entry, so files that
      // are newer than the entries are what an operation under way looks like. With
      // older ones, a removed dictionary would come back for a moment.
      const takeEntries = await saved.read().catch(logFailure);
      let stored: StoredDictionaries;
      try {
        stored = await store.list(endedImports);
      } catch (cause) {
        logFailure(cause);
        return false;
      }
      if (changes() !== before || takeEntries?.() === false) continue;
      takeOver(stored);
      return takeEntries !== undefined;
    }
  };

  /** The end of the reading that was asked for last. */
  let last: Promise<unknown> = started;
  /** The reading that has not begun, if any. */
  let next: Promise<boolean> | null = null;
  return () => {
    next ??= last.then(() => {
      next = null;
      return read();
    });
    last = next;
    return next;
  };
}
