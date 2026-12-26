// A DictionaryStore that comes back after a crash (DICT-20).
import { untilAborted } from "../until-aborted.ts";
import {
  LookupFailure,
  type DamagedDictionary,
  type DictionaryStore,
} from "./dictionary-store.ts";

/** Whether a call ended because the store has crashed. */
const isCrash = (cause: unknown): boolean =>
  cause instanceof LookupFailure && cause.reason === "crashed";

/**
 * The dictionaries of `store`, which this opens again after a crash: a search or a
 * removal that the crash ended is repeated once then, and an import fails, but the
 * next call opens the store first. Calls at the same time share one reopening.
 * When it fails, or a repeated call crashes again, that is the failure of these
 * calls only.
 *
 * What a reopening finds is told to nobody. A dictionary that can no longer be
 * opened then is damaged for a search.
 */
export function createRestartingStore({
  store,
  onCrash,
}: {
  store: DictionaryStore;
  /** Told the cause of a crash that no call rejects with, once for each. */
  onCrash: (cause: unknown) => void;
}): DictionaryStore {
  /**
   * The time since the store was opened last, which can end in one crash; a new
   * object for every opening.
   */
  let current: {
    crashed: boolean;
    /** Whether `onCrash` was told. */
    told: boolean;
    /** What the opening found. */
    readonly damaged: readonly DamagedDictionary[];
  } = { crashed: false, told: false, damaged: [] };
  /** The reopening that goes on, which everyone who needs one waits for. */
  let reopening: Promise<void> | null = null;

  /** Opens the store and forgets the crash before. */
  const open = async () => {
    const stored = await store.open();
    current = { crashed: false, told: false, damaged: stored.damaged };
    return stored;
  };
  /**
   * Opens the store again, unless that goes on already. Rejects as the crash did
   * when it does not open; the next call that needs it tries once more then.
   */
  const reopen = () =>
    (reopening ??= open()
      .then(
        () => {},
        (cause: unknown) => {
          throw new LookupFailure("crashed", "It did not open again.", {
            cause,
          });
        },
      )
      .finally(() => (reopening = null)));
  /**
   * Resolves when the store can be used, which may take a reopening. That goes on
   * for the others when `signal` fires.
   */
  const ready = async (signal: AbortSignal) => {
    if (!current.crashed) return;
    signal.throwIfAborted();
    await untilAborted(reopen(), signal);
  };
  /** Runs one call of the store, and notes when it ends by a crash. */
  const run = async <T>(call: () => Promise<T>): Promise<T> => {
    // The end of the call may come only after the next opening.
    const time = current;
    try {
      return await call();
    } catch (cause) {
      if (isCrash(cause)) time.crashed = true;
      throw cause;
    }
  };
  /**
   * Runs one call of the store as soon as it can be used, and once more when a
   * crash ends it. `signal` ends the waiting for the store.
   */
  const runRepeated = async <T>(
    call: () => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> => {
    await ready(signal);
    const time = current;
    try {
      return await run(call);
    } catch (cause) {
      if (!isCrash(cause)) throw cause;
      // Nobody else learns of it when the call succeeds after all.
      if (!time.told) onCrash(cause);
      time.told = true;
    }
    await ready(signal);
    return run(call);
  };

  return {
    open,
    async import(job, options) {
      await ready(options.signal);
      return run(() => store.import(job, options));
    },
    find: (dictionary, by, key, signal) =>
      runRepeated(async () => {
        signal.throwIfAborted();
        // Asking the store for it would be a mistake, but it was no mistake to
        // take it for a dictionary before the crash.
        const damaged = current.damaged.find(({ id }) => id === dictionary);
        if (damaged) {
          const { cause } = damaged;
          throw new LookupFailure("damaged", "It did not open.", { cause });
        }
        return store.find(dictionary, by, key, signal);
      }, signal),
    // Nothing can cancel a removal.
    remove: (id) =>
      runRepeated(() => store.remove(id), new AbortController().signal),
  };
}
