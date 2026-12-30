// A DictionaryStore that comes back after a crash and after the loss of the tab
// that did the work (DICT-2, DICT-20).
import { untilAborted } from "../until-aborted.ts";
import {
  isOwnerLost,
  LookupFailure,
  type DictionaryStore,
  type LookupFailureReason,
} from "./dictionary-store.ts";
import { createStoreOpenings } from "./store-openings.ts";

/** Whether a call ended because the store has crashed or has lost its owner. */
const isEnd = (cause: unknown): cause is LookupFailure =>
  cause instanceof LookupFailure &&
  (cause.reason === "crashed" || cause.reason === "owner-lost");

/**
 * The dictionaries of `store`, which this opens again after a crash, once a call
 * needs it, and after the loss of the owner, at once. A search, a removal or a
 * listing that one of them ended is repeated then: once after a crash and once after
 * a loss. An import starts again once after a loss, with no word of it, but fails
 * after a crash.
 *
 * Calls at the same time share one reopening. When it fails, or a call ends for
 * the same reason again, that is the failure of these calls only. The repeated calls
 * run one by one, in the order in which they were ended, and the other calls, also
 * an import that starts again, wait until no repeat is left.
 *
 * What a reopening finds is told to nobody, but a later `list` gives it. A
 * dictionary that can no longer be opened then is damaged for a search. A callback
 * given to `open` is not used: `onCrash` is told instead.
 */
export function createRestartingStore({
  store,
  onCrash,
}: {
  store: DictionaryStore;
  /**
   * Told the cause of a crash that no call rejects with, once for each. A loss is
   * no error, so it is not told.
   */
  onCrash: (cause: unknown) => void;
}): DictionaryStore {
  // Only one call at a time runs as reported by its caller: an import runs beside
  // no other import and no repeat, and the repeats run one by one.
  const { open, hasEnded, damaged, ready, run, runReportedByCaller } =
    createStoreOpenings({ store, onCrash });
  /** How many repeats wait or run. */
  let repeats = 0;
  /** Resolves once every repeat that is known has ended. */
  let repeated: Promise<void> = Promise.resolve();

  /**
   * Resolves when a call that is no repeat may run: no repeat is left, which it
   * could crash, and the store can be used.
   */
  const free = async (signal: AbortSignal) => {
    while (repeats > 0 || hasEnded()) {
      if (repeats > 0) await untilAborted(repeated, signal);
      else await ready(signal);
    }
  };
  /**
   * Runs a call once more that a crash or a loss has ended for this `reason`, after
   * the repeats before it and beside none of them, as each could crash the store
   * for the other one. A repeat that ends for the other reason is run again at the
   * same turn. When `signal` fires, the call gives up its turn, and those behind it
   * still wait for the ones before it.
   */
  const repeat = async <T>(
    call: () => Promise<T>,
    signal: AbortSignal,
    reason: LookupFailureReason,
  ): Promise<T> => {
    /** Why it has ended so far: each reason gives it one repeat (DICT-20). */
    const reasons = new Set([reason]);
    const before = repeated;
    let end!: () => void;
    const ended = new Promise<void>((resolve) => (end = resolve));
    repeated = before.then(() => ended);
    repeats += 1;
    try {
      // Before the turn, so that all share this reopening, also when it fails.
      await ready(signal);
      await untilAborted(before, signal);
      for (;;) {
        // The repeat before this one may have crashed the store again.
        await ready(signal);
        try {
          // After a loss alone it does not reject with a crash yet.
          return await (reasons.has("crashed")
            ? runReportedByCaller(call, signal)
            : run(call));
        } catch (cause) {
          if (!isEnd(cause) || reasons.has(cause.reason)) throw cause;
          reasons.add(cause.reason);
        }
      }
    } finally {
      repeats -= 1;
      end();
    }
  };
  /**
   * Runs one call of the store as soon as it may, and again when a crash or a loss
   * ends it. `signal` ends the waiting for the store.
   */
  const runRepeated = async <T>(
    call: () => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> => {
    await free(signal);
    try {
      return await run(call);
    } catch (cause) {
      if (!isEnd(cause)) throw cause;
      return repeat(call, signal, cause.reason);
    }
  };

  return {
    open,
    async import(job, options) {
      const { signal } = options;
      /** The highest share told, which a second try begins below. */
      let highest = -1;
      /** Passes on only a higher share, so that the progress never goes back. */
      const onProgress = (share: number) => {
        if (share <= highest) return;
        highest = share;
        options.onProgress(share);
      };
      /** One try of the import, whose crash is reported by rejecting. */
      const start = () =>
        runReportedByCaller(
          () => store.import(job, { signal, onProgress }),
          signal,
        );
      await free(signal);
      try {
        return await start();
      } catch (cause) {
        // Only a loss gives it another try, but no crash (DICT-20).
        if (!isOwnerLost(cause)) throw cause;
      }
      await free(signal);
      signal.throwIfAborted();
      return start();
    },
    find: (dictionary, by, key, signal) =>
      runRepeated(async () => {
        signal.throwIfAborted();
        // The store does not know it any more, but it was no mistake to take it
        // for a dictionary before the crash or the loss.
        const found = damaged().find(({ id }) => id === dictionary);
        if (found) {
          const { cause } = found;
          throw new LookupFailure("damaged", "It did not open.", { cause });
        }
        return store.find(dictionary, by, key, signal);
      }, signal),
    // Nothing can cancel a removal or a listing.
    remove: (id) =>
      runRepeated(() => store.remove(id), new AbortController().signal),
    list: (endedImports) =>
      runRepeated(() => store.list(endedImports), new AbortController().signal),
  };
}
