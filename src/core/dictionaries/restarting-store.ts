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

/** One time since the store was opened, which can end in one crash. */
interface Opening {
  crashed: boolean;
  /** What the opening found. */
  damaged: readonly DamagedDictionary[];
  /**
   * The signal of the call that runs and rejects with a crash, so that its caller
   * reports it. There is one at most: an import runs beside no other import and no
   * repeat, and the repeats run one by one.
   */
  rejecting?: AbortSignal | undefined;
}

/** An opening that nothing has happened to yet. */
const newOpening = (): Opening => ({ crashed: false, damaged: [] });

/**
 * The dictionaries of `store`, which this opens again after a crash: a search or a
 * removal that the crash ended is repeated once then, and an import fails, but the
 * next call opens the store first. Calls at the same time share one reopening.
 * When it fails, or a repeated call crashes again, that is the failure of these
 * calls only. The repeated calls run one by one, in the order in which the crash
 * ended them, and the other calls wait until no repeat is left.
 *
 * What a reopening finds is told to nobody. A dictionary that can no longer be
 * opened then is damaged for a search. A callback given to `open` is not used:
 * `onCrash` is told instead.
 */
export function createRestartingStore({
  store,
  onCrash,
}: {
  store: DictionaryStore;
  /** Told the cause of a crash that no call rejects with, once for each. */
  onCrash: (cause: unknown) => void;
}): DictionaryStore {
  /** The time since the store was opened last. */
  let current = newOpening();
  /** The reopening that goes on, which everyone who needs one waits for. */
  let reopening: Promise<void> | null = null;
  /** How many repeats wait or run. */
  let repeats = 0;
  /** Resolves once every repeat that is known has ended. */
  let repeated: Promise<void> = Promise.resolve();

  /** Opens the store and forgets the crash before. */
  const open = async () => {
    const opening = newOpening();
    const stored = await store.open((cause) => {
      opening.crashed = true;
      // A cancelled call rejects with the reason of its signal instead.
      if (!opening.rejecting || opening.rejecting.aborted) onCrash(cause);
    });
    opening.damaged = stored.damaged;
    current = opening;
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
  /**
   * Resolves when a call that is no repeat may run: no repeat is left, which it
   * could crash, and the store can be used.
   */
  const free = async (signal: AbortSignal) => {
    while (repeats > 0 || current.crashed) {
      if (repeats > 0) await untilAborted(repeated, signal);
      else await ready(signal);
    }
  };
  /** Runs a call that rejects when a crash ends it, unless `signal` has fired. */
  const runRejecting = async <T>(
    call: () => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> => {
    const opening = current;
    opening.rejecting = signal;
    try {
      return await call();
    } finally {
      opening.rejecting = undefined;
    }
  };
  /**
   * Runs a call once more that a crash has ended, after the repeats before it and
   * beside none of them, as each could crash the store for the other one. When
   * `signal` fires, the call gives up its turn, and those behind it still wait for
   * the ones before it.
   */
  const repeat = async <T>(
    call: () => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> => {
    const before = repeated;
    let end!: () => void;
    const ended = new Promise<void>((resolve) => (end = resolve));
    repeated = before.then(() => ended);
    repeats += 1;
    try {
      // Before the turn, so that all share this reopening, also when it fails.
      await ready(signal);
      await untilAborted(before, signal);
      // The repeat before this one may have crashed the store again.
      await ready(signal);
      return await runRejecting(call, signal);
    } finally {
      repeats -= 1;
      end();
    }
  };
  /**
   * Runs one call of the store as soon as it may, and once more when a crash ends
   * it. `signal` ends the waiting for the store.
   */
  const runRepeated = async <T>(
    call: () => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> => {
    await free(signal);
    try {
      return await call();
    } catch (cause) {
      if (!isCrash(cause)) throw cause;
    }
    return repeat(call, signal);
  };

  return {
    open,
    async import(job, options) {
      await free(options.signal);
      return runRejecting(() => store.import(job, options), options.signal);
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
