// Switching between the Audio tracks of a video on the production build, with the
// real <video> element and storage. In the fixtures "Russian · Dub" is the low
// tone and "English", which the file marks as default, the high one (QA-24).
import type { Page } from "@playwright/test";

import {
  audioRow,
  chooseAudioTrack,
  dismiss,
  openAudioMenu,
  playPause,
  showPanel,
  slowDown,
} from "./fixtures/controls.ts";
import { onPhone } from "./fixtures/device.ts";
import { videoFixture } from "./fixtures/file-dialog.ts";
import { heardTone } from "./fixtures/heard-tone.ts";
import {
  expectPaused,
  openVideo,
  pickVideo,
  videoTime,
} from "./fixtures/player.ts";
import { storedIn } from "./fixtures/storage.ts";
import { expect, test } from "./fixtures/test.ts";

/**
 * Demands that the Audio menu marks the row of `current` and not that of `other`;
 * the menu is closed again.
 */
async function expectMarked(page: Page, current: string, other: string) {
  await openAudioMenu(page);
  await expect(audioRow(page, current)).toBeChecked();
  await expect(audioRow(page, other)).not.toBeChecked();
  await dismiss(page);
}

for (const video of ["two-audio.mp4", "two-audio.mkv"]) {
  test(`lets the Audio track chosen in the menu be heard from where ${video} was`, async ({
    page,
  }) => {
    await openVideo(page, video);
    // The 4 s clip then lasts 8 s, so that it is not over before the switch.
    await slowDown(page);
    await playPause(page);
    // So far in that a video which started anew would be found behind.
    await expect.poll(() => videoTime(page)).toBeGreaterThan(1);
    expect(await heardTone(page)).toBe(1760);
    const before = await videoTime(page);

    await showPanel(page);
    await chooseAudioTrack(page, "Russian · Dub");

    await expect.poll(() => heardTone(page)).toBe(440);
    expect(await videoTime(page)).toBeGreaterThan(before);
    await expectPaused(page, false);
    await expectMarked(page, "Russian · Dub", "English");
  });
}

test("opens a new video in the Audio track chosen last, and one seen before in its own", async ({
  page,
}) => {
  const dialog = await openVideo(page, "two-audio.mp4");
  await chooseAudioTrack(page, "Russian · Dub");
  await expect
    .poll(() => storedIn(page, "video-states"))
    .toMatchObject([{ audioTrack: 1 }]);
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([{ audioPreference: { language: "ru", name: "Dub" } }]);

  // Another video, which has that track too and would open with English.
  await page.reload();
  await pickVideo(page, dialog, videoFixture("two-audio.mkv"));
  await playPause(page);
  expect(await heardTone(page)).toBe(440);
  await expectMarked(page, "Russian · Dub", "English");

  // From now on a new video would open with English.
  await chooseAudioTrack(page, "English");
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([{ audioPreference: { language: "en", name: null } }]);
  await page.reload();
  await pickVideo(page, dialog, {
    ...videoFixture("two-audio.mp4"),
    name: "renamed.mp4",
  });
  await playPause(page);
  expect(await heardTone(page)).toBe(440);
  await expectMarked(page, "Russian · Dub", "English");
});

test("goes to the next Audio track with A, and names it on the screen", async ({
  page,
}) => {
  test.skip(onPhone(), "The mobile UI has no keys (UI-6).");
  await openVideo(page, "two-audio.webm");
  await playPause(page);
  expect(await heardTone(page)).toBe(1760);

  // The one heard is the last of the two, so the next one is the first.
  await page.keyboard.press("KeyA");

  await expect(page.getByTestId("feedback")).toHaveText("Russian · Dub");
  await expect.poll(() => heardTone(page)).toBe(440);
});
