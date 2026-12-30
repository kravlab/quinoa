// The buttons of the control panel of the mobile UI (PLAY-1, PLAY-9). What their
// commands do is tested in core; each test here shows that a control runs its
// command.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { FakeFullscreen } from "../../core/testing/fake-fullscreen.ts";
import { button } from "../shared/testing/locators.ts";
import {
  rowButton,
  subtitlesButton,
} from "../shared/testing/subtitles-menu.ts";
import {
  renderPlayer,
  renderPlayerWithTracks,
} from "./testing/render-mobile.ts";

describe("the play/pause button", () => {
  it("plays the open video, then pauses it", async () => {
    const { engine } = await renderPlayer();

    await button("Play").click();
    expect(read(engine.playback).paused).toBe(false);

    await button("Pause").click();
    expect(read(engine.playback).paused).toBe(true);
    await expect.element(button("Play")).toBeVisible();
  });
});

describe("the Stop button", () => {
  it("pauses and returns to the start (PLAY-2)", async () => {
    const { engine } = await renderPlayer();
    await engine.play();
    engine.advance(5_000);

    await button("Stop").click();

    expect(read(engine.playback)).toMatchObject({ paused: true, timeMs: 0 });
  });
});

describe("the seek buttons", () => {
  it("move the video 5 s on and back (PLAY-3)", async () => {
    const { engine } = await renderPlayer(100_000);

    await button("Seek forward 5 s").click();
    await button("Seek forward 5 s").click();
    expect(read(engine.playback).timeMs).toBe(10_000);

    await button("Seek back 5 s").click();
    expect(read(engine.playback).timeMs).toBe(5_000);
  });
});

describe("the Cue buttons", () => {
  it("move to the next Cue, to its start and to the one before (PLAY-7)", async () => {
    const { engine } = await renderPlayerWithTracks();
    engine.seekTo(1_500);

    // Each goes 1 ms into its Cue.
    await button("Next cue").click();
    expect(read(engine.playback).timeMs).toBe(3_001);
    engine.seekTo(3_500);
    await button("Start of current cue").click();
    expect(read(engine.playback).timeMs).toBe(3_001);
    await button("Previous cue").click();
    expect(read(engine.playback).timeMs).toBe(1_001);
  });
});

describe("the time slider", () => {
  it("moves the video to another time (PLAY-1)", async () => {
    const { engine } = await renderPlayer(100_000);

    await page.getByRole("slider", { name: "Playback position" }).fill("40000");

    expect(read(engine.playback).timeMs).toBe(40_000);
  });
});

describe("the sound", () => {
  it("has a mute button and no volume control (PLAY-8)", async () => {
    const { engine } = await renderPlayer();

    await button("Mute").click();
    expect(engine.muted).toBe(true);
    await button("Unmute").click();
    expect(engine.muted).toBe(false);

    const sliders = page.getByRole("slider").elements();
    expect(sliders.map((slider) => slider.getAttribute("aria-label"))).toEqual([
      "Playback position",
    ]);
  });
});

describe("the Speed menu", () => {
  it("sets the speed of the video (PLAY-12)", async () => {
    const { engine } = await renderPlayer();

    await button("Speed: 1×").click();
    await page.getByRole("menuitemradio", { name: "1.5×" }).click();

    expect(engine.speed).toBe(1.5);
    await expect.element(button("Speed: 1.5×")).toBeVisible();
  });
});

describe("the Subtitles menu", () => {
  it("acts on the tracks of the video (PLAY-13)", async () => {
    const harness = await renderPlayerWithTracks();

    await subtitlesButton.click();
    await rowButton(1, "Unload").click();

    expect(harness.track1).toBeNull();
    expect(harness.trackOrNull(2)).not.toBeNull();
  });
});

describe("the fullscreen button", () => {
  it("enters and leaves fullscreen, saying which it does (PLAY-5)", async () => {
    const { fullscreen } = await renderPlayer();

    await button("Enter fullscreen").click();
    expect(read(fullscreen.active)).toBe(true);

    await button("Leave fullscreen").click();
    expect(read(fullscreen.active)).toBe(false);
  });

  it("is not there in a browser without fullscreen (PLAY-5)", async () => {
    await renderPlayer(10_000, {
      fullscreen: new FakeFullscreen({ available: false }),
    });

    await expect.element(button("Open")).toBeVisible();
    expect(page.getByRole("button", { name: /fullscreen/ }).elements()).toEqual(
      [],
    );
  });
});

describe("the Open button of the panel", () => {
  it("lets the user open another file (UI-9)", async () => {
    const { fileAccess } = await renderPlayer();
    fileAccess.nextPick("cancelled");

    await button("Open").click();

    expect(fileAccess.dialogsShown).toBe(2);
  });
});
