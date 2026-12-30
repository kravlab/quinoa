// What every ReloadMemory must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
import { describe, expect, it, onTestFinished } from "vitest";
import type { ReloadMemory } from "./reload-memory.ts";

/** One tab that remembers nothing yet. */
export interface ReloadMemoryHarness {
  /** The memory as the page has it that the tab loads next. */
  load(): ReloadMemory;
  /** Makes the browser refuse to keep and to give anything from now on. */
  makeUnusable(): void;
  /** Undoes what the harness stored and set; runs after every test. */
  dispose(): void;
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeReloadMemoryContract(
  name: string,
  setup: () => ReloadMemoryHarness,
): void {
  /** A harness that is disposed of when the test ends. */
  const start = () => {
    const harness = setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

  describe(`${name} as ReloadMemory`, () => {
    it("allows one reload for a cause, also after that reload", () => {
      const { load } = start();

      expect(load().note("newer-data")).toBe(true);
      expect(load().note("newer-data")).toBe(false);
    });

    it("allows one reload for each cause, however they take turns", () => {
      const { load } = start();
      load().note("newer-data");

      expect(load().note("missing-file")).toBe(true);
      expect(load().note("newer-data")).toBe(false);
      expect(load().note("missing-file")).toBe(false);
    });

    it("allows a reload for every cause again once cleared", () => {
      const { load } = start();
      load().note("newer-data");
      load().note("missing-file");

      load().clear();

      expect(load().note("newer-data")).toBe(true);
      expect(load().note("missing-file")).toBe(true);
    });

    // The tab could otherwise reload forever.
    it("allows no reload while nothing can be remembered, and does not throw", () => {
      const { load, makeUnusable } = start();
      makeUnusable();

      expect(load().note("newer-data")).toBe(false);
      expect(() => load().clear()).not.toThrow();
    });
  });
}
