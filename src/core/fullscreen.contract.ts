// What every Fullscreen must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
//
// It does not cover a browser without fullscreen: a real one cannot be made so
// from a test, and the fake's own test covers the fake.
import { describe, expect, it, onTestFinished } from "vitest";
import type { Fullscreen } from "./fullscreen.ts";
import { read } from "./observable.ts";

/** A Fullscreen that is available and not active, with what the contract needs. */
export interface FullscreenHarness {
  readonly fullscreen: Fullscreen;
  /**
   * Runs `action` as if from a handler of a user gesture, without which a browser
   * does not enter fullscreen, and resolves or rejects as `action` does.
   */
  withUserGesture(action: () => Promise<void>): Promise<void>;
  /** Leaves fullscreen the way the user does: without the Fullscreen. */
  leaveAsUser(): Promise<void>;
  /** Leaves fullscreen and frees what the harness holds; runs after every test. */
  dispose(): void | Promise<void>;
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeFullscreenContract(
  name: string,
  setup: () => Promise<FullscreenHarness>,
): void {
  /** A harness that is disposed of when the test ends. */
  const start = async () => {
    const harness = await setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

  describe(`${name} as Fullscreen`, () => {
    it("is available and not active at first", async () => {
      const { fullscreen } = await start();

      expect(fullscreen.available).toBe(true);
      expect(read(fullscreen.active)).toBe(false);
    });

    it("is active once entered", async () => {
      const { fullscreen, withUserGesture } = await start();

      await withUserGesture(() => fullscreen.enter());

      expect(read(fullscreen.active)).toBe(true);
    });

    it("is not active once left", async () => {
      const { fullscreen, withUserGesture } = await start();
      await withUserGesture(() => fullscreen.enter());

      await fullscreen.leave();

      expect(read(fullscreen.active)).toBe(false);
    });

    // Outside a user gesture: there is nothing for the browser to refuse.
    it("does nothing when entered while active", async () => {
      const { fullscreen, withUserGesture } = await start();
      await withUserGesture(() => fullscreen.enter());

      await fullscreen.enter();

      expect(read(fullscreen.active)).toBe(true);
    });

    it("does nothing when left while not active", async () => {
      const { fullscreen } = await start();

      await fullscreen.leave();

      expect(read(fullscreen.active)).toBe(false);
    });

    it("tells its subscribers, also when the user leaves", async () => {
      const harness = await start();
      const told: boolean[] = [];
      onTestFinished(
        harness.fullscreen.active.subscribe((active) => told.push(active)),
      );

      await harness.withUserGesture(() => harness.fullscreen.enter());
      await harness.leaveAsUser();

      await expect.poll(() => told).toEqual([false, true, false]);
    });
  });
}
