// The watchers of a page that goes or comes back, on targets of their own that the
// test sends the events to: no test can hide or leave the page it runs in.
import { describe, expect, it } from "vitest";
import {
  watchPageHidden,
  watchPageUnload,
  watchPageVisible,
} from "./page-visibility.ts";

/** A document that `watch` watches, and how often that has called. */
function watchedPage(watch: typeof watchPageHidden) {
  const page = document.implementation.createHTMLDocument();
  let visibility: DocumentVisibilityState = "visible";
  Object.defineProperty(page, "visibilityState", { get: () => visibility });
  let calls = 0;
  watch(() => (calls += 1), page);
  return {
    calls: () => calls,
    /** Changes the visibility as the browser does: the state, then the event. */
    turn(state: DocumentVisibilityState) {
      visibility = state;
      page.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

describe("watchPageHidden()", () => {
  it("calls every time the page becomes hidden", () => {
    const { calls, turn } = watchedPage(watchPageHidden);
    expect(calls()).toBe(0);

    turn("hidden");
    expect(calls()).toBe(1);

    turn("visible");
    turn("hidden");
    expect(calls()).toBe(2);
  });
});

describe("watchPageVisible()", () => {
  it("calls every time the page becomes visible again (STORE-23)", () => {
    const { calls, turn } = watchedPage(watchPageVisible);
    expect(calls()).toBe(0);

    turn("hidden");
    expect(calls()).toBe(0);

    turn("visible");
    expect(calls()).toBe(1);

    turn("hidden");
    turn("visible");
    expect(calls()).toBe(2);
  });
});

describe("watchPageUnload()", () => {
  it("calls every time the page is about to be left, and never asks the user", () => {
    // A target of its own: the event on the window would concern the test runner.
    const target = new EventTarget();
    let calls = 0;
    watchPageUnload(() => (calls += 1), target);
    expect(calls).toBe(0);

    const event = new Event("beforeunload", { cancelable: true });
    target.dispatchEvent(event);
    expect(calls).toBe(1);
    // A cancelled event makes the browser ask whether to leave.
    expect(event.defaultPrevented).toBe(false);

    // The page can stay after all, for example when a download began.
    target.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(calls).toBe(2);
  });
});
