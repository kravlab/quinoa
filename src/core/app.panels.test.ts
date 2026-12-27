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

describe.each([
  { id: "app.open-settings", panel: "settings" },
  { id: "app.open-about", panel: "about" },
] as const)("$id", ({ id, panel }) => {
  it("closes the pop-up and leaves the video paused, as dict.open-settings does (UI-9)", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");

    harness.app.commands.run({ id });

    expect(openPanelOf(harness)).toBe(panel);
    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness).paused).toBe(true);
  });
});

describe("app.open-menu", () => {
  it("opens the app menu and leaves the pop-up open (UI-9)", async () => {
    const harness = await withWords();
    clickWord(harness, "panic");

    harness.app.commands.run({ id: "app.open-menu" });

    expect(openPanelOf(harness)).toBe("menu");
    expect(popUpOf(harness)).not.toBeNull();
  });

  it("closes the app menu when it is open already", () => {
    const harness = new AppHarness();
    harness.app.commands.run({ id: "app.open-menu" });

    harness.app.commands.run({ id: "app.open-menu" });

    expect(openPanelOf(harness)).toBeNull();
  });
});

/** The commands that open a panel, with the panel each of them opens. */
const OPENINGS = [
  { id: "app.open-menu", panel: "menu" },
  { id: "dict.open-settings", panel: "dictionaries" },
  { id: "app.open-settings", panel: "settings" },
  { id: "app.open-about", panel: "about" },
] as const;

describe.each(OPENINGS)("the panel of $id", ({ id, panel }) => {
  it.each(["app.close-panel", "app.escape"] as const)(
    "is closed by %s (PLAY-16)",
    (closing) => {
      const harness = new AppHarness();
      harness.app.commands.run({ id });

      harness.app.commands.run({ id: closing });

      expect(openPanelOf(harness)).toBeNull();
    },
  );

  it.each(OPENINGS.filter((other) => other.id !== id))(
    "takes the place of the one of $id (UI-9)",
    (other) => {
      const harness = new AppHarness();
      harness.app.commands.run({ id: other.id });

      harness.app.commands.run({ id });

      expect(openPanelOf(harness)).toBe(panel);
    },
  );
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
