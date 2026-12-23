// The time slider of the desktop UI (PLAY-1).
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { renderDesktop } from "./testing/render-desktop.ts";

/** The desktop UI with a video of `durationMs` open. */
async function renderPlayer(durationMs: number | null): Promise<AppHarness> {
  const harness = await renderDesktop();
  harness.nextOpen({ durationMs });
  await harness.open("a.mp4");
  return harness;
}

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

  it("moves the video by a useful step with the arrow keys", async () => {
    const { engine } = await renderPlayer(100_000);
    slider.element().focus();

    await userEvent.keyboard("[ArrowRight]");

    expect(read(engine.playback).timeMs).toBe(1_000);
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

  it("does not jump back when it is released before the video has moved", async () => {
    const { engine } = await renderPlayer(100_000);
    // An engine that reports the new time only later, as a browser does.
    vi.spyOn(engine, "seekTo").mockImplementation(() => {});

    dragTo(60_000);
    await tick();
    release();
    await tick();

    await expect.element(slider).toHaveValue("60000");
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
