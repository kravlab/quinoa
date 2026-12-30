// The controls of the player on the production build, as the real
// <video> element of the browser takes them.
import type { Page } from "@playwright/test";

import { chooseSpeed, playPause } from "./fixtures/controls.ts";
import { onPhone } from "./fixtures/device.ts";
import { videoFixture } from "./fixtures/file-dialog.ts";
import { openVideo, slider, videoTime } from "./fixtures/player.ts";
import { changeSound, expectChangedSound } from "./fixtures/sound.ts";
import { expect, test } from "./fixtures/test.ts";

test("pauses the video and returns it to the start on Stop", async ({
  page,
}) => {
  await openVideo(page, "timecode.mp4");
  await playPause(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5);

  await page.getByRole("button", { name: "Stop" }).click();

  await expect(page.locator("video")).toHaveJSProperty("paused", true);
  await expect(page.locator("video")).toHaveJSProperty("currentTime", 0);
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:05");
});

// The video is as long as one step, so every step ends at an end of it. That
// shows the clamping and a step of 5 s or more. That two quick steps add up
// cannot show here: the engine contract checks what it rests on, that the engine
// holds a new time as soon as it is told to move.
for (const [device, by, back, forward] of [
  [
    "buttons",
    "the buttons",
    (page: Page) => page.getByRole("button", { name: "Seek back 5 s" }).click(),
    (page: Page) =>
      page.getByRole("button", { name: "Seek forward 5 s" }).click(),
  ],
  [
    "keys",
    "Ctrl+Left and Ctrl+Right",
    (page: Page) => page.keyboard.press("Control+ArrowLeft"),
    (page: Page) => page.keyboard.press("Control+ArrowRight"),
  ],
] as const) {
  test(`seeks with ${by}, no further than the ends`, async ({ page }) => {
    test.skip(
      onPhone() && device === "keys",
      "The mobile UI has no keys (UI-6).",
    );
    await openVideo(page, "timecode.mp4");
    const video = page.locator("video");
    // To the middle, where a click without a position lands.
    await slider(page).click();
    await expect.poll(() => videoTime(page)).toBeCloseTo(2.5, 1);

    for (const [step, time] of [
      [forward, 5],
      [forward, 5],
      [back, 0],
      [back, 0],
      [forward, 5],
    ] as const) {
      await step(page);
      await expect(video).toHaveJSProperty("currentTime", time);
    }
    await expect(video).toHaveJSProperty("paused", true);
  });
}

test("changes the speed of the video from the Speed menu", async ({ page }) => {
  await openVideo(page, "timecode.mp4");
  const video = page.locator("video");

  await chooseSpeed(page, "1.5×");

  await expect(video).toHaveJSProperty("playbackRate", 1.5);
  await expect(video).toHaveJSProperty("preservesPitch", true);
});

test("changes the speed of the video with [ and ]", async ({ page }) => {
  test.skip(onPhone(), "The mobile UI has no keys (UI-6).");
  await openVideo(page, "timecode.mp4");
  const video = page.locator("video");
  await chooseSpeed(page, "1.5×");

  await page.keyboard.press("BracketRight");
  await expect(video).toHaveJSProperty("playbackRate", 1.75);

  await page.keyboard.press("BracketLeft");
  await page.keyboard.press("BracketLeft");
  await expect(video).toHaveJSProperty("playbackRate", 1.25);
  await expect(video).toHaveJSProperty("preservesPitch", true);
});

/** The volume of the element, rounded, since a step leaves binary fractions. */
const volumeOf = (page: Page) =>
  page
    .locator("video")
    .evaluate((v: HTMLVideoElement) => Math.round(v.volume * 100) / 100);

test("changes the sound of the video from the slider and with Up, Down and M", async ({
  page,
}) => {
  test.skip(onPhone(), "The mobile UI has no volume and no keys (PLAY-8).");
  await openVideo(page, "h264-aac.mp4");
  const video = page.locator("video");

  await page.getByRole("slider", { name: "Volume" }).fill("0.4");
  await expect.poll(() => volumeOf(page)).toBe(0.4);

  // The focus is on the slider, which must not take a step of its own as well.
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => volumeOf(page)).toBe(0.45);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => volumeOf(page)).toBe(0.35);

  await page.keyboard.press("KeyM");
  await expect(video).toHaveJSProperty("muted", true);
  await page.keyboard.press("KeyM");
  await expect(video).toHaveJSProperty("muted", false);
  await page.getByRole("button", { name: "Mute", exact: true }).click();
  await expect(video).toHaveJSProperty("muted", true);
});

test("mutes the video with the button, and lets it be heard again", async ({
  page,
}) => {
  await openVideo(page, "h264-aac.mp4");
  const video = page.locator("video");

  await page.getByRole("button", { name: "Mute", exact: true }).click();
  await expect(video).toHaveJSProperty("muted", true);

  await page.getByRole("button", { name: "Unmute", exact: true }).click();
  await expect(video).toHaveJSProperty("muted", false);
});

// Each video gets a new element, which starts with defaults of its own.
test("keeps volume and mute, but not the speed, for the next video", async ({
  page,
}) => {
  const dialog = await openVideo(page, "timecode.mp4");
  const video = page.locator("video");
  await changeSound(page);
  await chooseSpeed(page, "1.25×");
  await expect(video).toHaveJSProperty("playbackRate", 1.25);

  await dialog.willPick(videoFixture("h264-aac.mp4"));
  await page.getByRole("button", { name: "Open", exact: true }).click();

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:02");
  await expect(video).toHaveJSProperty("playbackRate", 1);
  await expectChangedSound(page);
});
