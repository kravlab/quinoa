// A file of the app that the page cannot load any more, as after a release that
// removed it (BUILD-15), through the app.
import { describe, expect, it } from "vitest";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeReloadMemory } from "./testing/fake-reload-memory.ts";

/** The app in a tab that `reloadMemory` is of, which has just missed a file. */
async function missingFile(reloadMemory: FakeReloadMemory) {
  const harness = new AppHarness({ reloadMemory });
  await settled();
  harness.app.fileMissing();
  await settled();
  return harness;
}

describe("a missing file of the app (BUILD-15)", () => {
  it("reloads the page, but not again when it is missing after that", async () => {
    const reloadMemory = new FakeReloadMemory();

    expect((await missingFile(reloadMemory)).reloads).toBe(1);
    expect((await missingFile(reloadMemory)).reloads).toBe(0);
  });

  it("lets the version that waits take over (BUILD-13)", async () => {
    const harness = new AppHarness();
    await settled();
    harness.appUpdates.install();
    harness.appUpdates.install();

    harness.app.fileMissing();
    await settled();

    expect(harness.appUpdates.asked).toBe(1);
    expect(harness.reloads).toBe(1);
  });

  it("is told as an unexpected error once a reload has not helped (ERR-14)", async () => {
    const reloadMemory = new FakeReloadMemory();
    await missingFile(reloadMemory);
    const second = await missingFile(reloadMemory);

    second.app.reportUnexpectedError(new TypeError("no such file"));

    expect(second.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
  });

  it("is not forgotten by a page that starts well while it is about to reload", async () => {
    const reloadMemory = new FakeReloadMemory();
    const { app } = new AppHarness({ reloadMemory });
    app.fileMissing();
    app.uiStarted();
    await settled();

    expect((await missingFile(reloadMemory)).reloads).toBe(0);
  });
});
