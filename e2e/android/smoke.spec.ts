// The app in Chrome on Android, on the production build (QA-15). What it does in
// detail is tested in Chrome on Linux; here every part has to work at all.
import type { Page } from "@playwright/test";

import { closeTunnel } from "../../scripts/android-device.ts";
import { PREVIEW_PORT } from "../../scripts/preview-server.ts";
import type { Tone } from "../../src/platform/testing/tone.ts";
import { expectUi } from "../fixtures/app-menu.ts";
import { chooseAudioTrack, playPause, slowDown } from "../fixtures/controls.ts";
import { downloadButton, emptyArea, offer } from "../fixtures/decoder.ts";
import {
  htmlDictionaryFiles,
  importDictionaries,
  openDictionarySettings,
  openWithText,
  popUp,
  wordOf,
} from "../fixtures/dictionaries.ts";
import { replaceFileDialog } from "../fixtures/file-dialog.ts";
import { heardTone } from "../fixtures/heard-tone.ts";
import {
  CLOCK,
  clockColour,
  frameWhilePlaying,
  oldVideo,
} from "../fixtures/old-video.ts";
import {
  expectPaused,
  openVideo,
  pickVideo,
  videoTime,
} from "../fixtures/player.ts";
import { goOffline, untilAppIsStored } from "../fixtures/service-worker.ts";
import { cuesOf } from "../fixtures/subtitles-menu.ts";
import { expect, test } from "./device-test.ts";

/** Opens a video with subtitles and imports a dictionary with one article. */
async function openAndImport(page: Page) {
  const dialog = await openDictionarySettings(page);
  const bookname = "Quinoa test: Android";
  const files = htmlDictionaryFiles(bookname, {
    panic: "<p>A sudden fear.</p>",
  });
  await importDictionaries(page, dialog, files, bookname);
}

/** Demands the article of that dictionary in the bottom sheet of a tapped Word. */
async function expectArticle(page: Page) {
  await wordOf(page, 1, "panic").tap();
  await expect(popUp(page, "panic").getByRole("article")).toHaveText(
    "A sudden fear.",
  );
}

/** Demands that the open video plays. */
async function expectPlays(page: Page) {
  await playPause(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5);
}

/**
 * Does `action` with a finger resting on the video, which keeps the control panel
 * and its menus on the screen (PLAY-28). They go away 3 s after the last input
 * otherwise, and a slow device may need longer than that for one step.
 */
async function withPanelHeld(page: Page, action: () => Promise<void>) {
  const video = page.locator("video");
  const finger = { identifier: 0, clientX: 0, clientY: 0 };
  // Down before the panel is shown, so that its time never starts to run.
  await video.dispatchEvent("touchstart", { touches: [finger] });
  // No tap, whose end would lift the finger.
  await video.click();
  await action();
  await video.dispatchEvent("touchend", { touches: [] });
}

/**
 * Demands that this tone of the open video is heard, however long the device needs
 * for it: `heardTone` gives up after 3 s, and then it is asked again.
 */
const expectTone = (page: Page, tone: Tone) =>
  expect(async () => expect(await heardTone(page)).toBe(tone)).toPass();

test.describe("with no touch emulation", () => {
  // The app picks its UI by the primary pointer (UI-2), which `hasTouch` would
  // make coarse on any device. Without it, the device answers for itself.
  test.use({ hasTouch: false });

  test("starts with the mobile UI of its own accord", async ({ page }) => {
    await page.goto("/");

    await expectUi(page, "mobile");
  });
});

test("opens a video and its SRT picked together through a file input, and plays them", async ({
  page,
}) => {
  const dialog = await openWithText(page);

  // The dialog was that of an <input>: this list is what the browser told of it.
  expect(await dialog.calls()).toEqual([{ multiple: true }]);
  await expect(cuesOf(page, 1)).toHaveText("Do not panic");
  await expectPlays(page);
});

test("shows the article of a tapped Word from an imported dictionary, which a reload keeps", async ({
  page,
}) => {
  await openAndImport(page);

  // Loads the app again, so that the article comes from the storage.
  await openWithText(page);

  await expectArticle(page);
});

test("switches the Audio track of a video that plays, which goes on", async ({
  page,
}) => {
  await openVideo(page, "two-audio.mp4");
  // However slow the device is, the 4 s clip is then not over before the switch.
  await page.locator("video").evaluate((video: HTMLVideoElement) => {
    video.loop = true;
  });
  await slowDown(page);
  await playPause(page);
  // The high tone of "English", which the file marks as default (QA-24).
  await expectTone(page, 1760);

  await withPanelHeld(page, () => chooseAudioTrack(page, "Russian · Dub"));

  await expectTone(page, 440);
  await expectPaused(page, false);
  const now = await videoTime(page);
  // Not "greater": the clip may have started again.
  await expect.poll(() => videoTime(page)).not.toBe(now);
});

test("downloads the decoder and plays a video of an old format", async ({
  page,
}) => {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await downloadButton(emptyArea(page)).click();
  // The question stays while the decoder downloads.
  await expect(offer(page)).toHaveCount(0);

  await pickVideo(page, dialog, oldVideo(CLOCK));

  await expectPlays(page);
  const { at, colour } = await frameWhilePlaying(page);
  expect(colour).toBe(clockColour(at));
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("works with no network after the first launch", async ({
    context,
    device,
    page,
  }) => {
    await openAndImport(page);
    await untilAppIsStored(page);

    await goOffline(context);
    // Whatever Playwright may let through on Android has no server to reach.
    await closeTunnel(device, PREVIEW_PORT);

    await openWithText(page);
    await expectUi(page, "mobile");
    await expectPlays(page);
    await expectArticle(page);
  });
});
