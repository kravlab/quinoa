// The time slider of the desktop UI (PLAY-1).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

const slider = page.getByRole("slider", { name: "Playback position" });

/**
 * What the browser does while the user drags the slider: it moves the slider and
 * sends `input`, and `change` only on release. Vitest has no pointer to hold down.
 */
function dragTo(ms: number): void {
  const input = slider.element() as HTMLInputElement;
  input.valueAsNumber = ms;
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

/** The end of `dragTo`. */
function release(): void {
  slider.element().dispatchEvent(new Event("change", { bubbles: true }));
}

describe("the time slider", () => {
  it("shows how far the video is, and follows it", async () => {
    const { engine } = await renderPlayer(83_000);
    await expect.element(page.getByText("0:00 / 1:23")).toBeVisible();

    engine.play();
    engine.advance(5_000);

    await expect.element(page.getByText("0:05 / 1:23")).toBeVisible();
    await expect.element(slider).toHaveValue("5000");
    await expect
      .element(slider)
      .toHaveAttribute("aria-valuetext", "0:05 of 1:23");
  });

  it("moves the video to the time it is set to", async () => {
    const { engine } = await renderPlayer(100_000);

    // The middle of the slider.
    await slider.click();

    expect(read(engine.playback).timeMs).toBeGreaterThan(49_000);
    expect(read(engine.playback).timeMs).toBeLessThan(51_000);
  });

  it("leaves Left and Right to Cue navigation while focused (PLAY-15)", async () => {
    const harness = await renderPlayer(100_000);
    await harness.pickFile(1, srtFile("a.srt"));
    slider.element().focus();

    await userEvent.keyboard("[ArrowRight]");
    expect(read(harness.engine.playback).timeMs).toBe(1_001);
    harness.engine.seekTo(50_000);
    await userEvent.keyboard("[ArrowLeft]");

    expect(read(harness.engine.playback).timeMs).toBe(1_001);
  });

  it.each([
    ["Home", 0],
    ["End", 100_000],
    // A tenth of the video.
    ["PageUp", 60_000],
    ["PageDown", 40_000],
  ])("moves the video with %s while focused", async (key, expected) => {
    const { engine } = await renderPlayer(100_000);
    engine.seekTo(50_000);
    await expect.element(slider).toHaveValue("50000");
    slider.element().focus();

    await userEvent.keyboard(`[${key}]`);

    expect(read(engine.playback).timeMs).toBe(expected);
  });

  it("stays where the user drags it while the video plays on", async () => {
    const { engine } = await renderPlayer(100_000);
    engine.play();

    dragTo(60_000);
    engine.advance(2_000);
    await tick();
    await expect.element(slider).toHaveValue("60000");
    await expect.element(page.getByText("1:00 / 1:40")).toBeVisible();

    release();
    engine.advance(1_000);
    await expect.element(slider).toHaveValue("63000");
  });

  it("stays where it is released, also over a paused video", async () => {
    const { engine } = await renderPlayer(100_000);

    dragTo(60_000);
    release();
    await tick();

    // The engine holds the new time at once, so nothing has to be held back.
    await expect.element(slider).toHaveValue("60000");
    await expect.element(page.getByText("1:00 / 1:40")).toBeVisible();
    expect(read(engine.playback).timeMs).toBe(60_000);
  });

  it("cannot be used while the duration is not known", async () => {
    const { engine } = await renderPlayer(null);
    engine.play();
    engine.advance(5_000);

    await expect.element(slider).toBeDisabled();
    await expect.element(page.getByText("0:05 / --:--")).toBeVisible();
    await expect
      .element(slider)
      .toHaveAttribute("aria-valuetext", "0:05, duration unknown");
  });
});
