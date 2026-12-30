// A newer version of the app whose storage a tab with an older one holds
// (BUILD-16).
import { describe, expect, it, vi } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";

/** The Notice of BUILD-16. */
const CLOSE_OTHERS = { code: "build.close-other-windows", params: {} };

/** The app while an older tab keeps its connection, which `close` closes. */
async function blocked(): Promise<{ harness: AppHarness; close: () => void }> {
  const older = new FakeAppStorage();
  const { close } = await older.open();
  const storage = new FakeAppStorage({ newerThan: older });
  const harness = new AppHarness({ storage });
  await settled();
  return { harness, close };
}

describe("an opening that is blocked by another tab", () => {
  it("asks to close the other windows after 3 s, not before", async () => {
    const { harness } = await blocked();

    harness.clock.advance(2999);
    expect(harness.notices).toEqual([]);

    harness.clock.advance(1);
    expect(harness.notices).toEqual([CLOSE_OTHERS]);
  });

  it("asks nothing when it succeeds before", async () => {
    const { harness, close } = await blocked();
    harness.clock.advance(2999);

    close();
    await settled();
    harness.clock.advance(1);

    expect(harness.notices).toEqual([]);
    expect(harness.clock.waiting).toBe(0);
  });

  it("takes the Notice back once it succeeds (ERR-20)", async () => {
    const { harness, close } = await blocked();
    harness.clock.advance(3000);

    close();
    await settled();

    expect(harness.notices).toEqual([]);
  });

  it("asks once, however often it is told to be blocked", async () => {
    const older = new FakeAppStorage();
    const { close } = await older.open();
    const storage = new FakeAppStorage({ newerThan: older });
    const open = storage.open.bind(storage);
    /** Tells the app once more that its storage is blocked, as the last open may. */
    let blockAgain = () => {};
    storage.open = (events) => {
      blockAgain = () => events?.onBlocked?.();
      return open(events);
    };
    const harness = new AppHarness({ storage });
    await settled();
    harness.clock.advance(1000);
    blockAgain();

    harness.clock.advance(3000);
    expect(harness.notices).toEqual([CLOSE_OTHERS]);
    expect(harness.logger.entries).toHaveLength(1);

    close();
    await settled();
    expect(harness.notices).toEqual([]);
  });

  // The UI must be there for the user to see the Notice (UI-2).
  it("does not hold the start of the UI up longer than 1 s", async () => {
    const { harness } = await blocked();
    const started = vi.fn();
    void harness.app.uiChoiceAtStart.then(started);

    harness.clock.advance(1000);
    await settled();

    expect(started).toHaveBeenCalledExactlyOnceWith("auto");
  });

  it("takes it back also when it fails in the end (STORE-16)", async () => {
    const { harness, close } = await blocked();
    harness.clock.advance(3000);
    harness.storage.failOpen(new Error("cannot migrate"));

    close();
    await settled();

    expect(harness.notices).toEqual([
      { code: "store.settings-not-saved", params: {} },
    ]);
  });
});
