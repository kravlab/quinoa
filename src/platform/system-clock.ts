// Clock of core on the time and the timers of the browser.
import type { Clock } from "../core/clock.ts";

/** One is enough for the app: it holds no state of its own. */
export function createSystemClock(): Clock {
  return {
    now: () => Date.now(),
    after(ms, callback) {
      const timer = setTimeout(callback, ms);
      return () => clearTimeout(timer);
    },
  };
}
