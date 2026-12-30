import { describe, expect, it } from "vitest";
import { describeFullscreenContract } from "../fullscreen.contract.ts";
import { read } from "../observable.ts";
import { FakeFullscreen } from "./fake-fullscreen.ts";

describeFullscreenContract("FakeFullscreen", () => {
  const fullscreen = new FakeFullscreen();
  return Promise.resolve({
    fullscreen,
    // The fake asks for no gesture.
    withUserGesture: (action) => action(),
    leaveAsUser() {
      fullscreen.leaveFromOutside();
      return Promise.resolve();
    },
    dispose: () => fullscreen.leave(),
  });
});

describe("FakeFullscreen", () => {
  it("can be built as a browser without fullscreen", async () => {
    const fullscreen = new FakeFullscreen({ available: false });

    expect(fullscreen.available).toBe(false);
    await expect(fullscreen.enter()).rejects.toThrow("No fullscreen here.");
    expect(read(fullscreen.active)).toBe(false);
  });

  it("refuses to enter once told to, and stays not active", async () => {
    const fullscreen = new FakeFullscreen();
    const cause = new Error("not allowed");
    fullscreen.refuseEnter(cause);

    await expect(fullscreen.enter()).rejects.toBe(cause);
    expect(read(fullscreen.active)).toBe(false);
  });
});
