// What several tabs remember on the production build, two pages of one context
// with their real storage: the last writer wins (QA-18, STORE-12).
import type { Page } from "@playwright/test";

import {
  chooseSpeed,
  dismiss,
  stepSubtitleOffset,
} from "./fixtures/controls.ts";
import { openWithText } from "./fixtures/dictionaries.ts";
import {
  replaceFileDialog,
  textFile,
  videoFixture,
} from "./fixtures/file-dialog.ts";
import { openVideo, slider, videoTime } from "./fixtures/player.ts";
import {
  changeSound,
  expectChangedSound,
  storedSound,
} from "./fixtures/sound.ts";
import { storedIn } from "./fixtures/storage.ts";
import { srt } from "./fixtures/subtitle-text.ts";
import {
  openMenu,
  openWithTrack1,
  rowButton,
  trackRow,
} from "./fixtures/subtitles-menu.ts";
import { expect, test } from "./fixtures/test.ts";

const CUE = textFile("timecode.srt", srt([0, 6, "Bottom text"]));

/**
 * Loads the app and opens the video of `timecode.mp4` under `name`: it is the
 * same video by its Video fingerprint, but pages that are open together must not
 * share the files that the replaced dialog writes.
 */
async function openCopy(page: Page, name: string) {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await dialog.willPick({ ...videoFixture("timecode.mp4"), name });
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(slider(page)).toBeVisible();
}

test("keeps all of the Video state of the page that wrote last, which no open page picks up", async ({
  page,
  context,
}) => {
  const dialog = await openVideo(page, "timecode.mp4");
  const second = await context.newPage();
  await openCopy(second, "copy.mp4");
  await openMenu(page);
  await dialog.willPick(CUE);
  await rowButton(page, 1, "Pick file").click();
  await expect(rowButton(page, 1, "Unload")).toBeVisible();
  await dismiss(page);
  await expect
    .poll(() => storedIn(page, "video-states"))
    .toMatchObject([{ tracks: { 1: { offsetMs: 0 }, 2: null } }]);

  // A click without a position lands in the middle of the 5 s.
  await slider(second).click();

  // All of it is that of the second page, which has no track.
  await expect
    .poll(() => storedIn(page, "video-states"))
    .toEqual([
      {
        speed: 1,
        positionMs: expect.closeTo(2500, -2),
        tracks: { 1: null, 2: null },
      },
    ]);
  expect(await videoTime(page)).toBe(0);

  await stepSubtitleOffset(page, 1, "later");
  await chooseSpeed(page, "1.5×");

  // And now all of it is that of the first one, also the position.
  await expect
    .poll(() => storedIn(page, "video-states"))
    .toMatchObject([
      {
        speed: 1.5,
        positionMs: 0,
        tracks: { 1: { offsetMs: 100 }, 2: null },
      },
    ]);
  await expect(second.locator("video")).toHaveJSProperty("playbackRate", 1);
  expect(await videoTime(second)).toBeCloseTo(2.5, 1);
  await expect(second.getByTestId("track-1")).toHaveCount(0);

  const third = await context.newPage();
  await openCopy(third, "third.mp4");

  await expect(third.locator("video")).toHaveJSProperty("playbackRate", 1.5);
  await expect(third.locator("video")).toHaveJSProperty("currentTime", 0);
  await openMenu(third);
  for (const text of ["timecode.srt", "+0.1 s"]) {
    await expect(
      trackRow(third, 1).getByText(text, { exact: true }),
    ).toBeVisible();
  }
});

test("keeps all of the App settings of the page that wrote last, which no open page picks up", async ({
  page,
  context,
}) => {
  await openWithTrack1(page, CUE);
  const second = await context.newPage();
  await openWithText(second, { video: "h264-aac" });
  await openMenu(second);
  await rowButton(second, 1, "Increase font size").click();
  await dismiss(second);
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([{ muted: false, fontSizePercent: { 1: 5.5, 2: null } }]);

  await changeSound(page);

  // The size that the second page chose is gone with the rest of its settings.
  await expect
    .poll(() => storedIn(page, "app-settings"))
    .toMatchObject([
      { ...storedSound(), fontSizePercent: { 1: null, 2: null } },
    ]);
  await expect(second.locator("video")).toHaveJSProperty("muted", false);
  await expect(second.locator("video")).toHaveJSProperty("volume", 1);
  await openMenu(page);
  await expect(
    trackRow(page, 1).getByText("5.0 %", { exact: true }),
  ).toBeVisible();

  const third = await context.newPage();
  await openCopy(third, "third.mp4");

  await expectChangedSound(third);
});
