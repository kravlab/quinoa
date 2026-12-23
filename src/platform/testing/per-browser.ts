// Facts that differ between the browsers the tests run in (QA-6).
import { server } from "vitest/browser";

/** The one of `answers` that holds in the browser under test. */
export function inThisBrowser<T>(answers: { chromium: T; webkit: T }): T {
  const { browser } = server;
  if (browser === "chromium" || browser === "webkit") return answers[browser];
  throw new Error(`Nothing is pinned for the browser ${browser}.`);
}
