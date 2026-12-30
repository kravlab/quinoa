// The time seam of ARCH-19: what time it is, and running something later.

/** The time and the timers of core, which a test moves as it likes (QA-3). */
export interface Clock {
  /** The current time, in milliseconds of Unix time. */
  now(): number;
  /**
   * Runs `callback` once, `ms` milliseconds from now, and returns the function
   * that cancels it. Cancelling after it ran, or again, does nothing.
   */
  after(ms: number, callback: () => void): () => void;
}
