// What every AppUpdates must do (QA-2). The same suite checks the platform
// implementation in Chrome and the fake the unit tests use, so that the fake
// cannot drift from the real thing.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { AppUpdates } from "./app-updates.ts";
import { read } from "./observable.ts";

/** A browser that has no version of the app installed yet. */
export interface AppUpdatesHarness {
  /** Has the browser install the next version; resolves once that has ended. */
  install(): Promise<void>;
  /** The AppUpdates of one more tab, which has just loaded the app. */
  openTab(): Promise<AppUpdates>;
  /** The same for a tab that got its page from a version that is replaced by now. */
  openReplacedTab(): Promise<AppUpdates>;
  /** Undoes what the harness installed and opened; runs after every test. */
  dispose(): Promise<void>;
}

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeAppUpdatesContract(
  name: string,
  setup: () => AppUpdatesHarness,
): void {
  /** A harness that is disposed of when the test ends. */
  const start = () => {
    const harness = setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

  /** Waits until `updates` tells whether a version waits. */
  const told = (updates: AppUpdates, waiting: boolean) =>
    vi.waitFor(() => expect(read(updates.waiting)).toBe(waiting));

  describe(`${name} as AppUpdates`, () => {
    it("tells of a new version that is installed while the app runs", async () => {
      const { install, openTab } = start();
      await install();
      const updates = await openTab();
      expect(read(updates.waiting)).toBe(false);

      await install();

      await told(updates, true);
    });

    it("tells a tab that opens while a new version waits already", async () => {
      const { install, openTab } = start();
      await install();
      await openTab();
      await install();

      await told(await openTab(), true);
    });

    it("lets the version that waits take over, and tells every tab once", async () => {
      const { install, openTab } = start();
      await install();
      const asking = await openTab();
      const other = await openTab();
      await install();
      await told(asking, true);
      await told(other, true);
      const askingTold = vi.fn();
      const otherTold = vi.fn();
      asking.onTakenOver(askingTold);
      other.onTakenOver(otherTold);

      await asking.activate();

      await told(asking, false);
      await told(other, false);
      await vi.waitFor(() => expect(otherTold).toHaveBeenCalled());
      // Whatever else the tabs hear of the takeover has arrived by then.
      await openTab();
      expect(askingTold).toHaveBeenCalledTimes(1);
      expect(otherTold).toHaveBeenCalledTimes(1);
    });

    it("tells of each takeover until a listener ends it", async () => {
      const { install, openTab } = start();
      await install();
      const updates = await openTab();
      const first = vi.fn();
      const second = vi.fn();
      const end = updates.onTakenOver(first);
      updates.onTakenOver(second);
      await install();
      await updates.activate();
      await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(1));

      end();
      await install();
      await updates.activate();

      await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(2));
      expect(first).toHaveBeenCalledTimes(1);
    });

    // A page may have to reload before it has told that a new version waits
    // (BUILD-15).
    it("lets a version take over right after the start of the page", async () => {
      const { install, openTab } = start();
      await install();
      const old = await openTab();
      await install();
      const onTakenOver = vi.fn();
      old.onTakenOver(onTakenOver);

      await (await openTab()).activate();

      await vi.waitFor(() => expect(onTakenOver).toHaveBeenCalled());
    });

    it("takes the first version for no new one (BUILD-12)", async () => {
      const { install, openTab } = start();
      const updates = await openTab();
      const onTakenOver = vi.fn();
      updates.onTakenOver(onTakenOver);
      await updates.activate();

      await install();
      await updates.activate();

      // Whatever the tab hears of the installation has arrived by then.
      await openTab();
      expect(read(updates.waiting)).toBe(false);
      expect(onTakenOver).not.toHaveBeenCalled();
    });

    it("tells a page whose version was replaced before it started (BUILD-13)", async () => {
      const { install, openReplacedTab } = start();
      await install();

      const updates = await openReplacedTab();

      expect(await updates.startedReplaced()).toBe(true);
    });

    it("takes no page of the version in use for a replaced one", async () => {
      const { install, openTab } = start();
      const first = await openTab();
      await install();
      const second = await openTab();
      await install();
      const third = await openTab();

      for (const updates of [first, second, third]) {
        expect(await updates.startedReplaced()).toBe(false);
      }
    });
  });
}
