// How the fakes give up what they wait for when they are cancelled, as what they
// stand in for does.

/** What `work` resolves to, or a rejection as soon as `signal` fires (ARCH-23). */
export function unlessAborted<T>(
  work: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
    void work.then(resolve);
  });
}
