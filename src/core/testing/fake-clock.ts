import type { Clock } from "../clock.ts";

/** A callback waiting for its time. */
interface Timer {
  readonly due: number;
  readonly callback: () => void;
}

/** Stands in for the time and the timers in unit tests (QA-3). */
export class FakeClock implements Clock {
  /** A fixed time, so that a test can write down what it expects. */
  #now = 1_893_456_000_000;
  /** The timers still waiting, in the order they were made. */
  readonly #timers: Timer[] = [];

  /** The time, which only `advance` moves. */
  now(): number {
    return this.#now;
  }

  /** How many timers are waiting, to see that none is left behind. */
  get waiting(): number {
    return this.#timers.length;
  }

  /** Keeps the timer until the clock is advanced to its time or it is cancelled. */
  after(ms: number, callback: () => void): () => void {
    const timer = { due: this.#now + ms, callback };
    this.#timers.push(timer);
    return () => this.#drop(timer);
  }

  /** Takes a timer out of the waiting ones, if it is still there. */
  #drop(timer: Timer): void {
    const at = this.#timers.indexOf(timer);
    if (at >= 0) this.#timers.splice(at, 1);
  }

  /**
   * Lets `ms` pass, moving the time and the timers together (QA-3): every
   * callback due by then runs in the order of its time and sees that time.
   */
  advance(ms: number): void {
    const end = this.#now + ms;
    // Asked anew after each callback, which may make or cancel a timer. The
    // sort is stable: timers of one time run in the order they were made.
    for (;;) {
      const [next] = this.#timers
        .filter((timer) => timer.due <= end)
        .sort((a, b) => a.due - b.due);
      if (!next) break;
      this.#now = next.due;
      this.#drop(next);
      next.callback();
    }
    this.#now = end;
  }
}
