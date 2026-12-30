import { describe, expect, it } from "vitest";
import { createValue, read, type Observable } from "./observable.ts";

describe("read", () => {
  it("gives the value there is now and keeps no subscription", () => {
    let subscriptions = 0;
    const observable: Observable<string> = {
      subscribe(run) {
        subscriptions += 1;
        run("now");
        return () => void (subscriptions -= 1);
      },
    };

    expect(read(observable)).toBe("now");
    expect(subscriptions).toBe(0);
  });
});

describe("createValue", () => {
  it("runs a new subscriber at once with the current value", () => {
    const seen: number[] = [];

    createValue(1).subscribe((value) => seen.push(value));

    expect(seen).toEqual([1]);
  });

  it("notifies every subscriber of a new value", () => {
    const value = createValue(1);
    const first: number[] = [];
    const second: number[] = [];
    value.subscribe((seen) => first.push(seen));
    value.subscribe((seen) => second.push(seen));

    value.set(2);

    expect(value.get()).toBe(2);
    expect(first).toEqual([1, 2]);
    expect(second).toEqual([1, 2]);
  });

  it("notifies nobody when set to an Object.is-equal value", () => {
    const value = createValue(Number.NaN);
    const seen: number[] = [];
    value.subscribe((next) => seen.push(next));

    value.set(Number.NaN);

    expect(seen).toEqual([Number.NaN]);
  });

  it("stops notifying a subscriber that unsubscribed", () => {
    const value = createValue(1);
    const seen: number[] = [];
    const unsubscribe = value.subscribe((next) => seen.push(next));

    unsubscribe();
    value.set(2);

    expect(seen).toEqual([1]);
  });

  // One function may serve two places, and each ends its own subscription.
  it("keeps the second subscription of a function when the first ends", () => {
    const value = createValue(1);
    const seen: number[] = [];
    /** The one function that subscribes twice. */
    const run = (next: number) => seen.push(next);
    const unsubscribeFirst = value.subscribe(run);
    value.subscribe(run);

    unsubscribeFirst();
    value.set(2);

    expect(seen).toEqual([1, 1, 2]);
  });

  it("leaves every subscriber on the newest value when one of them sets", () => {
    const value = createValue(0);
    const before: number[] = [];
    const after: number[] = [];
    value.subscribe((next) => before.push(next));
    value.subscribe((next) => {
      if (next === 1) value.set(2);
    });
    value.subscribe((next) => after.push(next));

    value.set(1);

    expect(value.get()).toBe(2);
    expect(before.at(-1)).toBe(2);
    expect(after.at(-1)).toBe(2);
  });

  it("skips a subscriber that another one ends while being notified", () => {
    const value = createValue(1);
    const own: number[] = [];
    const ended: number[] = [];
    const kept: number[] = [];
    const endOwn = value.subscribe((next) => {
      own.push(next);
      if (next === 2) {
        endOwn();
        endOther();
      }
    });
    const endOther = value.subscribe((next) => ended.push(next));
    value.subscribe((next) => kept.push(next));

    value.set(2);
    value.set(3);

    expect(own).toEqual([1, 2]);
    expect(ended).toEqual([1]);
    expect(kept).toEqual([1, 2, 3]);
  });
});
