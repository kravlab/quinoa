// Follows the storage that the origin takes while a work runs (QA-19). It holds no
// DOM of its own, so that a test in Node can run it.

/** Reads the usage and waits between two readings. */
interface Sampling {
  /** The bytes that the origin stores now, as the browser estimates them. */
  usage: () => Promise<number>;
  /** The pause between two readings while the work runs, in milliseconds. */
  everyMs: number;
}

/**
 * Runs `work` and reads the usage before it, again and again while it runs, and
 * once more after it. Gives its result with how much more than before the origin
 * stored at most and at the end; a peak between two readings goes unseen.
 */
export async function growthWhile<T>(
  work: () => Promise<T>,
  { usage, everyMs }: Sampling,
): Promise<{ result: T; peakBytes: number; keptBytes: number }> {
  const before = await usage();
  let peak = before;
  let running = true;
  const done = work().finally(() => (running = false));
  /** Keeps the highest reading until the work has ended. */
  const sample = async () => {
    while (running) {
      peak = Math.max(peak, await usage());
      await new Promise((resolve) => setTimeout(resolve, everyMs));
    }
  };
  const [result] = await Promise.all([done, sample()]);
  const after = await usage();
  return {
    result,
    peakBytes: Math.max(peak, after) - before,
    keptBytes: after - before,
  };
}
