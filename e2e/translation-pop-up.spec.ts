// Clicks on the Words of the subtitles, on the production build with the real
// engine: the Translation pop-up with no dictionary connected, what it does to
// playback, and the way from it to the dictionary settings.
import type { Page } from "@playwright/test";

import { dismiss, playPause } from "./fixtures/controls.ts";
import {
  closeDictionarySettings,
  dictionarySettings,
  expectBesideCue,
  popUp,
  uncoverVideo,
  wordOf,
} from "./fixtures/dictionaries.ts";
import { textFile } from "./fixtures/file-dialog.ts";
import { openVideo, videoTime } from "./fixtures/player.ts";
import { srt } from "./fixtures/subtitle-text.ts";
import { expect, test } from "./fixtures/test.ts";

/** Demands that the video is paused, or that it plays. */
const expectPaused = (page: Page, paused: boolean) =>
  expect(page.locator("video")).toHaveJSProperty("paused", paused);

/** Opens the clip of 5 s with a Cue on Track 1 that lasts all of it. */
const openWithText = (page: Page) =>
  openVideo(
    page,
    "timecode.mp4",
    textFile("timecode.srt", srt([0, 6, "Do <i>not</i> panic"])),
  );

test("a click on a Word pauses the video where it is, and closing the pop-up plays it on", async ({
  page,
}) => {
  await openWithText(page);
  await playPause(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.3);

  const before = await videoTime(page);
  await wordOf(page, 1, "panic").click();
  await expect(popUp(page, "panic")).toBeVisible();
  await expectPaused(page, true);
  const after = await videoTime(page);
  expect(after).toBeGreaterThanOrEqual(before);

  await expectBesideCue(page, "panic", 1);

  await dismiss(page);

  await expect(popUp(page, "panic")).toBeHidden();
  await expectPaused(page, false);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(after);
});

test("the pop-up moves to a Word of the other track, and a click outside closes it", async ({
  page,
}) => {
  const dialog = await openWithText(page);
  await page.getByRole("button", { name: "Subtitles", exact: true }).click();
  await dialog.willPick(textFile("second.srt", srt([0, 6, "Keine Panik"])));
  await page
    .getByRole("group", { name: "Track 2", exact: true })
    .getByRole("button", { name: "Pick file" })
    .click();
  await uncoverVideo(page);
  await wordOf(page, 1, "not").click();
  await expect(popUp(page, "not")).toBeVisible();

  await wordOf(page, 2, "Panik").click();

  await expect(popUp(page, "not")).toBeHidden();
  await expect(popUp(page, "Panik")).toBeVisible();
  await expectBesideCue(page, "Panik", 2);

  await page.getByTestId("video-area").click({ position: { x: 10, y: 10 } });

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectPaused(page, true);
});

test("the pop-up without a dictionary leads to the dictionary settings, and the video stays paused", async ({
  page,
}) => {
  await openWithText(page);
  await playPause(page);
  // It plays, so that staying paused below says something.
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.3);
  await wordOf(page, 1, "panic").click();

  await popUp(page, "panic")
    .getByRole("button", { name: "Connect a dictionary" })
    .click();

  await expect(dictionarySettings(page)).toBeVisible();
  await expect(popUp(page, "panic")).toBeHidden();
  await expectPaused(page, true);

  await closeDictionarySettings(page);

  await expectPaused(page, true);
  await playPause(page);
  await expectPaused(page, false);
});
