// One import after another, whichever tab asks for it (DICT-2).
import { untilAborted } from "../until-aborted.ts";

/**
 * Gives a function that runs each `work` once every one before it has ended. When
 * `signal` fires while a work waits, it is given up at once with the reason, and
 * those behind it still wait for the ones before it.
 */
export function createImportTurns(): <T>(
  work: () => Promise<T>,
  signal: AbortSignal,
) => Promise<T> {
  /** The end of all work so far; it never rejects. */
  let last: Promise<unknown> = Promise.resolve();
  return (work, signal) => {
    const before = last;
    const ended = untilAborted(before, signal).then(work);
    last = before.then(() => ended).catch(() => {});
    return ended;
  };
}
