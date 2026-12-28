/**
 * A signal that fires as soon as one of these does, with the same reason: core
 * cannot use `AbortSignal.any` (ARCH-21). None of them has fired yet.
 */
export function eitherSignal(...signals: readonly AbortSignal[]): AbortSignal {
  const either = new AbortController();
  for (const signal of signals) {
    /** Hands on the reason of the one that has fired. */
    const abort = () => either.abort(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
  }
  return either.signal;
}
