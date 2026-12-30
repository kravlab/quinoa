import { describe, expect, it } from "vitest";
import { describeClockContract } from "../clock.contract.ts";
import { FakeClock } from "./fake-clock.ts";

describeClockContract("FakeClock", () => {
  const clock = new FakeClock();
  return {
    clock,
    pass(ms) {
      clock.advance(ms);
      return Promise.resolve();
    },
  };
});

describe("FakeClock", () => {
  it("starts at a fixed time and moves only as far as told", () => {
    const clock = new FakeClock();
    expect(clock.now()).toBe(1_893_456_000_000);

    clock.advance(1500);

    expect(clock.now()).toBe(1_893_456_001_500);
  });

  it("runs the timers in the order of their time, each at its time", () => {
    const clock = new FakeClock();
    const ran: [string, number][] = [];
    /** Makes a callback that records the name and the time at which it ran. */
    const note = (name: string) => () => ran.push([name, clock.now()]);
    clock.after(300, note("late"));
    clock.after(100, note("early"));

    clock.advance(1000);

    expect(ran).toEqual([
      ["early", 1_893_456_000_100],
      ["late", 1_893_456_000_300],
    ]);
    expect(clock.now()).toBe(1_893_456_001_000);
  });

  it("also runs what a callback schedules within the time let pass", () => {
    const clock = new FakeClock();
    const ran: number[] = [];
    /** Records the time and schedules itself again 5 s later. */
    const tick = () => {
      ran.push(clock.now());
      clock.after(5000, tick);
    };
    clock.after(5000, tick);
    clock.after(12_000, () => ran.push(clock.now()));

    clock.advance(15_000);

    expect(ran).toEqual([
      1_893_456_005_000, 1_893_456_010_000, 1_893_456_012_000,
      1_893_456_015_000,
    ]);
  });

  it("tells how many timers are waiting", () => {
    const clock = new FakeClock();
    const cancel = clock.after(10, () => {});
    clock.after(20, () => {});
    expect(clock.waiting).toBe(2);

    cancel();
    expect(clock.waiting).toBe(1);

    clock.advance(20);
    expect(clock.waiting).toBe(0);
  });
});
