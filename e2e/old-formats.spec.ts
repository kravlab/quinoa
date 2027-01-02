// Videos in old formats, which Quinoa converts while it plays them (ADR 0005),
// and the question about their decoder, on the production build.
import { t } from "../src/ui/shared/messages.ts";
import { playPause, showPanel } from "./fixtures/controls.ts";
import {
  downloadButton,
  downloadOffered,
  emptyArea,
  expectDecoder,
  offer,
  untilAnswerIsStored,
} from "./fixtures/decoder.ts";
import { replaceFileDialog } from "./fixtures/file-dialog.ts";
import { heardTone } from "./fixtures/heard-tone.ts";
import {
  CLOCK,
  clockColour,
  frameWhilePlaying,
  LOGGED_NEEDS_DECODER,
  oldVideo,
  pickRefused,
  shownColour,
} from "./fixtures/old-video.ts";
import {
  clickTime,
  expectPaused,
  pickVideo,
  slider,
  videoTime,
} from "./fixtures/player.ts";
import { expect, test } from "./fixtures/test.ts";

test("offers the decoder at the first start, and no more after Not now", async ({
  page,
}) => {
  await page.goto("/");
  await expect(offer(page)).toBeVisible();
  await expect(downloadButton(emptyArea(page))).toBeVisible();

  await emptyArea(page).getByRole("button", { name: "Not now" }).click();

  await expect(offer(page)).toHaveCount(0);
  await untilAnswerIsStored(page);
  await page.reload();
  // Declined and not downloaded, and still not asked.
  await expectDecoder(page, "absent");
  await expect(offer(page)).toHaveCount(0);
});

test("downloads the decoder offered at the first start, which is then not offered again", async ({
  page,
}) => {
  await page.goto("/");

  await downloadOffered(page);

  await page.reload();
  await expectDecoder(page, "present");
  await expect(offer(page)).toHaveCount(0);
});

test("opens an AVI that it refused for want of the decoder, once that is downloaded, and plays it", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_NEEDS_DECODER);
  const dialog = await replaceFileDialog(page);
  await page.goto("/");

  await pickRefused(page, dialog, oldVideo(CLOCK));

  const refusal = t("code.open.needs-decoder", { file: CLOCK });
  const notice = page.getByRole("alert");
  await expect(notice).toContainText(refusal);
  await expect(downloadButton(notice)).toBeVisible();
  await expect(emptyArea(page)).toContainText(refusal);

  await downloadButton(emptyArea(page)).click();

  // By itself: nothing is picked again.
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:08");
  await expect(notice).toHaveCount(0);
  await playPause(page);
  // The tone of the first four seconds of the clip.
  expect(await heardTone(page)).toBe(440);
  expect(await videoTime(page)).toBeLessThan(4);
  const { at, colour } = await frameWhilePlaying(page);
  expect(colour).toBe(clockColour(at));
  await expect.poll(() => videoTime(page)).toBeGreaterThan(at + 0.5);
});

test("shows the picture of the position that the time slider is clicked at, in an AVI", async ({
  page,
  guard,
}) => {
  guard.allow(LOGGED_NEEDS_DECODER);
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await pickRefused(page, dialog, oldVideo(CLOCK));

  // The Download of the Notice, which opens the video as well.
  await downloadButton(page.getByRole("alert")).click();

  await expect(slider(page)).toHaveAttribute("aria-valuetext", "0:00 of 0:08");
  await expect.poll(() => shownColour(page)).toBe(clockColour(0));

  // Forward, back, and forward again: each time the picture of that second.
  for (const second of [5, 1, 6]) {
    await clickTime(page, (second + 0.5) / 8);

    await expect(slider(page)).toHaveAttribute(
      "aria-valuetext",
      `0:0${second} of 0:08`,
    );
    await expect.poll(() => shownColour(page)).toBe(clockColour(second));
  }

  await playPause(page);
  // The tone of the last four seconds.
  expect(await heardTone(page)).toBe(1760);
});

test("plays an MKV with AC-3 silent, and with sound from the same position once the decoder is there", async ({
  page,
}) => {
  const dialog = await replaceFileDialog(page);
  await page.goto("/");
  await pickVideo(page, dialog, oldVideo("h264-ac3.mkv"));
  const notice = page.getByRole("status");
  await expect(notice).toContainText(
    t("code.play.sound-needs-decoder", { file: "h264-ac3.mkv" }),
  );
  const video = page.locator("video");
  // The 2 s clip is then not over while it is listened to.
  await video.evaluate((video: HTMLVideoElement) => {
    video.loop = true;
  });
  await playPause(page);
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5);
  await expect(heardTone(page)).rejects.toThrow(
    "paused: false, ended: false, audio: running",
  );
  // A phone has hidden its control panel by now.
  await showPanel(page);
  await playPause(page);
  await expectPaused(page, true);
  await clickTime(page, 0.5);
  const position = await videoTime(page);
  const silent = await video.elementHandle();

  await downloadButton(notice).click();

  // The same file is opened anew, in another <video>.
  await expect.poll(() => silent!.evaluate((v) => v.isConnected)).toBe(false);
  await expect(notice).toHaveCount(0);
  await expectPaused(page, true);
  await expect.poll(() => videoTime(page)).toBeCloseTo(position, 1);
  await playPause(page);
  expect(await heardTone(page)).toBe(440);
});
