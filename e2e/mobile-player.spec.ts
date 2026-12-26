// The player of the mobile UI in the real browser, under real touches: its control
// panel, the Notices and the screen that turns (PLAY-6, PLAY-10, PLAY-28, ERR-8).
import type { Page } from "@playwright/test";

import { playPause, slowDown } from "./fixtures/controls.ts";
import { textFile } from "./fixtures/file-dialog.ts";
import { openVideo, slider, videoTime } from "./fixtures/player.ts";
import { putFinger } from "./fixtures/pointer.ts";
import { boxOf, srt } from "./fixtures/subtitle-text.ts";
import { cuesOf } from "./fixtures/subtitles-menu.ts";
import { expect, test } from "./fixtures/test.ts";

test.skip(({ isMobile }) => !isMobile, "The touches of the mobile UI.");

/** Demands that the video goes on from where it is now. */
async function expectPlaying(page: Page) {
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
  const now = await videoTime(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(now);
}

test("hides the panel during playback and brings it back by a tap on the video, which plays on", async ({
  page,
}) => {
  await openVideo(page, "timecode.mp4");
  // It then lasts 10 s, longer than the panel stays.
  await slowDown(page);
  await playPause(page);
  await expect(slider(page)).toHaveCount(0);

  await page.locator("video").tap();

  await expect(slider(page)).toBeVisible();
  await expectPlaying(page);
});

test("closes a Notice that a finger swipes sideways, and no other", async ({
  page,
}) => {
  // A broken block in one file, and an ignored file: a warning about each.
  const partly = `${srt([0, 6, "Good"])}\n2\n00:00:01 --> 00:00:02\nNo\n`;
  await openVideo(
    page,
    "timecode.mp4",
    textFile("timecode.srt", partly),
    textFile("notes.txt"),
  );
  const ignored = page.getByRole("status").filter({ hasText: "notes.txt" });
  const skipped = page.getByRole("status").filter({ hasText: "timecode.srt" });
  await expect(ignored).toBeVisible();
  await expect(skipped).toBeVisible();
  const { x, y, width, height } = await boxOf(ignored);

  const finger = await putFinger(page, { x: x + 20, y: y + height / 2 });
  await finger.moveTo({ x: x + width - 20, y: y + height / 2 });
  // Sooner than its 6 s are over, which do not run under a finger (ERR-6).
  await expect(ignored).toBeVisible();
  await finger.lift();

  await expect(ignored).toHaveCount(0, { timeout: 1_000 });
  await expect(skipped).toBeVisible();
});

test("plays on when the phone is turned, over the whole screen and with all of the panel", async ({
  page,
}) => {
  await openVideo(
    page,
    "timecode.mp4",
    textFile("timecode.srt", srt([0, 6, "Hello"])),
  );
  await slowDown(page);
  await playPause(page);
  const upright = page.viewportSize()!;

  for (const size of [
    { width: upright.height, height: upright.width },
    upright,
  ]) {
    await page.setViewportSize(size);

    await expect
      .poll(() => page.locator("video").boundingBox())
      .toEqual({ x: 0, y: 0, ...size });
    // A tap, or the panel could be gone by the time the phone is turned back.
    await page.locator("video").tap();
    for (const name of ["Pause", "Next cue", "Subtitles", "Open"]) {
      await expect(
        page.getByRole("button", { name, exact: true }),
      ).toBeInViewport({ ratio: 1 });
    }
    await expect
      .poll(async () => (await boxOf(cuesOf(page, 1))).bottom)
      .toBeLessThanOrEqual((await boxOf(slider(page))).y);
    await expectPlaying(page);
  }
});
