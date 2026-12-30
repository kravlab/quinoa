// The buttons of the control panel (PLAY-1). What their commands do is tested in
// core; each test here shows that a button runs its command.
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { FakeFullscreen } from "../../core/testing/fake-fullscreen.ts";
import { button, outlineOf } from "../shared/testing/locators.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

describe("the panel in a narrow window", () => {
  it("wraps its controls instead of leaving the window", async () => {
    await page.viewport(320, 500);
    await renderPlayer();
    await expect.element(button("Open")).toBeVisible();

    const controls = [...document.querySelectorAll("main :is(button, input)")];
    const boxes = controls.map((control) => control.getBoundingClientRect());

    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(320);
      expect(box.bottom).toBeLessThanOrEqual(500);
    }
    // The time slider keeps a length that can still be used.
    const slider = page.getByRole("slider", { name: "Playback position" });
    expect(
      slider.element().getBoundingClientRect().width,
    ).toBeGreaterThanOrEqual(96);
    // The volume slider stays beside its mute button.
    /** How far down the window the middle of an element is. */
    const middleOf = (element: Element) => {
      const { top, height } = element.getBoundingClientRect();
      return top + height / 2;
    };
    expect(
      middleOf(page.getByRole("slider", { name: "Volume" }).element()),
    ).toBeCloseTo(middleOf(button("Mute").element()), 0);
    // The buttons that move through the video stay together in one row.
    const row = middleOf(button("Seek back 5 s").element());
    for (const name of [
      "Previous cue",
      "Start of current cue",
      "Next cue",
      "Seek forward 5 s",
    ]) {
      expect(middleOf(button(name).element()), name).toBeCloseTo(row, 0);
    }
  });
});

describe("the Stop button", () => {
  it("pauses and returns to the start (PLAY-2)", async () => {
    const { engine } = await renderPlayer();
    engine.play();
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

describe("the fullscreen button", () => {
  it("enters and leaves fullscreen, saying which it does (PLAY-5)", async () => {
    const { fullscreen } = await renderPlayer();

    await button("Enter fullscreen").click();
    expect(read(fullscreen.active)).toBe(true);

    await button("Leave fullscreen").click();
    expect(read(fullscreen.active)).toBe(false);
    await expect.element(button("Enter fullscreen")).toBeVisible();
  });

  it("follows the user who leaves without the app", async () => {
    const { fullscreen } = await renderPlayer();
    const entering = outlineOf("Enter fullscreen");
    await button("Enter fullscreen").click();
    await expect.element(button("Leave fullscreen")).toBeVisible();

    fullscreen.leaveFromOutside();

    await expect.element(button("Enter fullscreen")).toBeVisible();
    expect(outlineOf("Enter fullscreen")).toBe(entering);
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
