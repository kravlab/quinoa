// Entering and leaving fullscreen (PLAY-5, PLAY-16), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeFullscreen } from "./testing/fake-fullscreen.ts";

/** Whether the app says it is in fullscreen. */
function activeOf({ app }: AppHarness): boolean {
  return read(app.fullscreen.active);
}

describe("play.toggle-fullscreen", () => {
  // A browser allows it only during the user gesture that runs the command.
  it("enters fullscreen before the run of the command returns", () => {
    const harness = new AppHarness();
    expect(harness.app.fullscreen.available).toBe(true);

    harness.app.commands.run({ id: "play.toggle-fullscreen" });

    expect(activeOf(harness)).toBe(true);
  });
});

describe("play.toggle-fullscreen in fullscreen", () => {
  it("leaves it", async () => {
    const harness = new AppHarness();
    harness.app.commands.run({ id: "play.toggle-fullscreen" });
    await settled();

    harness.app.commands.run({ id: "play.toggle-fullscreen" });

    expect(activeOf(harness)).toBe(false);
  });
});

describe("play.toggle-fullscreen without fullscreen", () => {
  it("does nothing (PLAY-5)", async () => {
    const fullscreen = new FakeFullscreen({ available: false });
    const harness = new AppHarness({ fullscreen });
    expect(harness.app.fullscreen.available).toBe(false);

    harness.app.commands.run({ id: "play.toggle-fullscreen" });
    await settled();

    expect(activeOf(harness)).toBe(false);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("a browser that refuses fullscreen", () => {
  it("is an unexpected error", async () => {
    const harness = new AppHarness();
    const cause = new Error("not allowed");
    harness.fullscreen.refuseEnter(cause);

    harness.app.commands.run({ id: "play.toggle-fullscreen" });
    await settled();

    expect(harness.notices).toEqual([
      { code: "app.unexpected-error", params: {} },
    ]);
    expect(harness.logger.entries).toMatchObject([{ cause }]);
  });
});

describe("app.escape", () => {
  it("leaves fullscreen (PLAY-16)", async () => {
    const harness = new AppHarness();
    harness.app.commands.run({ id: "play.toggle-fullscreen" });
    await settled();

    harness.app.commands.run({ id: "app.escape" });

    expect(activeOf(harness)).toBe(false);
  });
});

describe("app.escape outside fullscreen", () => {
  it("does nothing", async () => {
    const harness = new AppHarness();

    harness.app.commands.run({ id: "app.escape" });
    await settled();

    expect(activeOf(harness)).toBe(false);
    expect(harness.logger.entries).toEqual([]);
  });
});
