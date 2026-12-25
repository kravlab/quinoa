// What every Clock must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
//
// It asserts only that nothing happens too early: how late a real timer may be
// is not ours to promise. The fake's own test covers its exact times.
import { describe, expect, it } from "vitest";
import type { Clock } from "./clock.ts";

/**
 * A browser rounds the time it tells and the time a timer waits separately, so a
 * real timer may look early by a millisecond or so.
 */
const ROUNDING = 2;

/** A Clock with what the contract needs to let time go by. */
export interface ClockHarness {
  readonly clock: Clock;
  /** Resolves once `ms` have passed and the timers due in them have run. */
  pass(ms: number): Promise<void>;
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeClockContract(
  name: string,
  setup: () => ClockHarness,
): void {
  describe(`${name} as Clock`, () => {
    it("tells the time in milliseconds of Unix time", () => {
      const { clock } = setup();

      expect(clock.now()).toBeGreaterThan(Date.UTC(2020, 0, 1));
      expect(Number.isInteger(clock.now())).toBe(true);
    });

    it("tells a later time once some has passed", async () => {
      const { clock, pass } = setup();
      const start = clock.now();

      await pass(20);

      expect(clock.now() - start).toBeGreaterThanOrEqual(20);
    });

    it("runs a callback once, later and not before its time", async () => {
      const { clock, pass } = setup();
      const start = clock.now();
      const ran: number[] = [];

      clock.after(20, () => ran.push(clock.now()));

      expect(ran).toEqual([]);
      await pass(40);
      expect(ran).toHaveLength(1);
      expect(ran[0]! - start).toBeGreaterThanOrEqual(20 - ROUNDING);
    });

    it("never runs a cancelled callback", async () => {
      const { clock, pass } = setup();
      let ran = 0;

      const cancel = clock.after(20, () => (ran += 1));
      cancel();
      await pass(40);

      expect(ran).toBe(0);
    });

    it("does nothing when cancelled after the run or twice", async () => {
      const { clock, pass } = setup();
      const ran: string[] = [];
      const cancelRan = clock.after(1, () => ran.push("first"));
      await pass(10);
      const cancelTwice = clock.after(20, () => ran.push("cancelled"));
      clock.after(20, () => ran.push("second"));

      cancelRan();
      cancelTwice();
      cancelTwice();
      await pass(40);

      expect(ran).toEqual(["first", "second"]);
    });
  });
}
