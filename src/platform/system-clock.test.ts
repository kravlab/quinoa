// The Clock of platform in Chrome, on real timers: its waits are tiny.
import { describeClockContract } from "../core/clock.contract.ts";
import { createSystemClock } from "./system-clock.ts";

describeClockContract("createSystemClock", () => ({
  clock: createSystemClock(),
  async pass(ms) {
    const start = Date.now();
    // Timers run in the order they are due, so those of the clock have run by
    // now; the time it tells may still lag behind what a timer counts.
    await new Promise((resolve) => setTimeout(resolve, ms));
    while (Date.now() - start < ms) {
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
  },
}));
