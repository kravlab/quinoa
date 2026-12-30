// What the tests expect of a tab to which something has happened that is no concern
// of its user.
import { expect } from "vitest";
import type { AppHarness } from "./app-harness.ts";

/** Expects that the tab was told of nothing, and its log neither. */
export function expectNothingTold({ notices, logger }: AppHarness): void {
  expect(notices).toEqual([]);
  expect(logger.entries).toEqual([]);
}
