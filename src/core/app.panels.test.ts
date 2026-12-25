// The panel that lies over the video and what Esc closes first (PLAY-16, POP-24),
// through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { clickWord, popUpOf, withWords } from "./testing/clicked-word.ts";
import { playbackOf } from "./testing/open-video.ts";

/** Which panel is open; null for none. */
const openPanelOf = ({ app }: AppHarness) => read(app.openPanel);

describe("dict.open-settings", () => {
  it("opens the dictionary settings, also with no video open", () => {
    const harness = new AppHarness();
    expect(openPanelOf(harness)).toBeNull();

    harness.app.commands.run({ id: "dict.open-settings" });

    expect(openPanelOf(harness)).toBe("dictionaries");
  });

  it("neither pauses a playing video nor closes its session (UI-9)", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });

    harness.app.commands.run({ id: "dict.open-settings" });

    expect(playbackOf(harness).paused).toBe(false);
  });

  it("closes the pop-up and leaves the video paused (POP-24)", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");

    harness.app.commands.run({ id: "dict.open-settings" });

    expect(popUpOf(harness)).toBeNull();
    expect(openPanelOf(harness)).toBe("dictionaries");
    expect(playbackOf(harness).paused).toBe(true);
  });
});

describe("app.close-panel", () => {
  it("closes the open panel", () => {
    const harness = new AppHarness();
    harness.app.commands.run({ id: "dict.open-settings" });

    harness.app.commands.run({ id: "app.close-panel" });

    expect(openPanelOf(harness)).toBeNull();
  });
});

describe("app.escape", () => {
  it("closes the pop-up, then the panel, then leaves fullscreen (PLAY-16)", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle-fullscreen" });
    await settled();
    harness.app.commands.run({ id: "dict.open-settings" });
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");
    /** What is still there after one more Esc. */
    const afterEsc = () => {
      harness.app.commands.run({ id: "app.escape" });
      return {
        popUp: popUpOf(harness) !== null,
        panel: openPanelOf(harness) !== null,
        fullscreen: read(harness.app.fullscreen.active),
      };
    };

    expect(afterEsc()).toEqual({ popUp: false, panel: true, fullscreen: true });
    // As closing the pop-up does otherwise (POP-8).
    expect(playbackOf(harness).paused).toBe(false);
    expect(afterEsc()).toEqual({
      popUp: false,
      panel: false,
      fullscreen: true,
    });
    expect(afterEsc()).toEqual({
      popUp: false,
      panel: false,
      fullscreen: false,
    });
  });
});
