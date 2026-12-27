// Waiting for something only so long, on the time seam (ARCH-19).
import type { Clock } from "./clock.ts";

/**
 * What `work` resolves with, or undefined when that takes longer than `ms` by
 * `clock`: then `work` goes on, but nobody hears of it. `work` must not reject.
 */
export function within<T>(
  clock: Clock,
  ms: number,
  work: Promise<T>,
): Promise<T | undefined> {
  return new Promise((resolve) => {
    const cancel = clock.after(ms, () => resolve(undefined));
    void work.then((result) => {
      cancel();
      resolve(result);
    });
  });
}
