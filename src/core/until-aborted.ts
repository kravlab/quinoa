// Giving up what cannot be cancelled itself (ARCH-23).

/**
 * What `work` settles with, or a rejection with `signal.reason` as soon as
 * `signal` fires. The work goes on unheeded then, so that it must do nothing that
 * matters to anyone else.
 */
export function untilAborted<T>(
  work: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    /** Rejects with the reason of the signal, without waiting for the work. */
    const giveUp = () => reject(signal.reason);
    if (signal.aborted) giveUp();
    signal.addEventListener("abort", giveUp, { once: true });
    void work
      .then(resolve, reject)
      .then(() => signal.removeEventListener("abort", giveUp));
  });
}
