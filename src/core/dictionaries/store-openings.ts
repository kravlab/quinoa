// Opening a DictionaryStore again after a crash or the loss of the owner of its pool
// (DICT-2, DICT-20).
import { untilAborted } from "../until-aborted.ts";
import {
  isOwnerLost,
  LookupFailure,
  type DamagedDictionary,
  type DictionaryStore,
  type StoredDictionaries,
} from "./dictionary-store.ts";

/** One time since the store was opened, which can end in one crash or loss. */
interface Opening {
  /** What has ended it; null while the store can be used. */
  end: LookupFailure | null;
  /** What the opening found. */
  damaged: readonly DamagedDictionary[];
  /** The signal of the call that `runReportedByCaller` runs. */
  callerReports?: AbortSignal | undefined;
}

/** An opening that nothing has happened to yet. */
const newOpening = (): Opening => ({ end: null, damaged: [] });

/** The openings of one store, of which only the last one counts. */
export interface StoreOpenings {
  /** Opens the store and forgets the crash or the loss before. */
  open(): Promise<StoredDictionaries>;
  /** Whether a crash or a loss has ended the last opening. */
  hasEnded(): boolean;
  /** The dictionaries that the last opening could not open. */
  damaged(): readonly DamagedDictionary[];
  /**
   * Resolves when the store can be used, which may take a reopening. That goes on
   * for the others when `signal` fires. Rejects with a LookupFailure for the same
   * reason as the calls that were ended when the store does not open.
   */
  ready(signal: AbortSignal): Promise<void>;
  /** Runs a call of the store, which every call but `open` has to go through. */
  run<T>(call: () => Promise<T>): Promise<T>;
  /**
   * As `run`, for a call that rejects when a crash ends it and whose caller reports
   * that, so that `onCrash` is not told, unless `signal` has fired. Only one such
   * call may run at a time.
   */
  runReportedByCaller<T>(
    call: () => Promise<T>,
    signal: AbortSignal,
  ): Promise<T>;
}

/**
 * The openings of `store`. After a loss it is opened again at once, so that a new
 * owner is chosen when the old tab closes (DICT-2), and after a crash as soon as a
 * call needs it. All who need it share one reopening; when that fails, the next
 * call that needs it tries once more.
 */
export function createStoreOpenings({
  store,
  onCrash,
}: {
  store: DictionaryStore;
  /** Told the cause of a crash that no call rejects with, but of no loss. */
  onCrash: (cause: unknown) => void;
}): StoreOpenings {
  /** The time since the store was opened last. */
  let current = newOpening();
  /** The reopening that goes on, which everyone who needs one waits for. */
  let reopening: Promise<void> | null = null;
  /** The calls that have not settled. */
  const running = new Set<Promise<unknown>>();

  /** Keeps the call among those that a reopening waits for until it has settled. */
  const run = async <T>(call: () => Promise<T>): Promise<T> => {
    const ended = call();
    running.add(ended);
    try {
      return await ended;
    } finally {
      running.delete(ended);
    }
  };
  /** Opens the store and begins a new time since the last opening. */
  const open = async () => {
    const opening = newOpening();
    const stored = await store.open((cause) => {
      opening.end = cause;
      if (isOwnerLost(cause)) {
        void reopenAtOnce();
        return;
      }
      // A cancelled call rejects with the reason of its signal instead.
      if (!opening.callerReports || opening.callerReports.aborted) {
        onCrash(cause);
      }
    });
    opening.damaged = stored.damaged;
    current = opening;
    return stored;
  };
  /**
   * Opens the store again after this end, unless that goes on already, but only
   * when every call has settled that was ended: the store removes the rest of an
   * import that it knows to have failed (DICT-8).
   */
  const reopen = ({ reason }: LookupFailure) =>
    (reopening ??= Promise.allSettled(running)
      .then(open)
      .then(
        () => {},
        (cause: unknown) => {
          throw new LookupFailure(reason, "It did not open again.", { cause });
        },
      )
      .finally(() => (reopening = null)));
  /** Opens the store again after a loss; a failure is left to the next call. */
  const reopenAtOnce = async () => {
    // What is lost may have been opened by a reopening that is about to end. It has
    // succeeded then: the store tells of no loss when it does not open.
    await reopening;
    if (current.end) await reopen(current.end).catch(() => {});
  };

  return {
    open,
    hasEnded: () => current.end !== null,
    damaged: () => current.damaged,
    async ready(signal) {
      if (!current.end) return;
      signal.throwIfAborted();
      await untilAborted(reopen(current.end), signal);
    },
    run,
    async runReportedByCaller(call, signal) {
      const opening = current;
      opening.callerReports = signal;
      try {
        return await run(call);
      } finally {
        opening.callerReports = undefined;
      }
    },
  };
}
