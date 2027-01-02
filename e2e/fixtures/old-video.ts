// The clips of the old formats (QA-24) in the tests, and what a test sees of the
// one that tells its time.
import type { Page } from "@playwright/test";

import { t } from "../../src/ui/shared/messages.ts";
import { emptyArea } from "./decoder.ts";
import { videoFixture, type FileDialog, type TestFile } from "./file-dialog.ts";
import { loggedError } from "./logged.ts";

/**
 * Eight seconds of Xvid and MP3 in AVI: one solid colour per second, and a tone
 * of 440 Hz that becomes 1760 Hz at 4 s (scripts/old-video-fixtures.ts).
 */
export const CLOCK = "clock-xvid-mp3.avi";

/** The guard's report of the app logging that a video needs the decoder. */
export const LOGGED_NEEDS_DECODER = loggedError(
  "open.needs-decoder",
  /VideoOpenError: The video cannot be opened: needs-decoder/,
);

/** A clip of the old formats, under its own name. */
export const oldVideo = (name: string): TestFile => ({
  name,
  content: videoFixture(`old/${name}`).content,
});

/** Picks a video in the empty video area, which the app may refuse. */
export async function pickRefused(
  page: Page,
  dialog: FileDialog,
  video: TestFile,
) {
  await dialog.willPick(video);
  await emptyArea(page)
    .getByRole("button", { name: t("command.app.open-file") })
    .click();
}

/**
 * The colour of each second of the clock clip, by whether red, green and blue
 * are in it.
 */
const CLOCK_SECONDS = [
  ...["100", "010", "001", "110"],
  ...["101", "011", "111", "000"],
];

/** The names of those colours, in the same order. */
const COLOUR_NAMES = [
  ...["red", "lime", "blue", "yellow"],
  ...["magenta", "cyan", "white", "black"],
];

/** The colour that the clock clip has at `seconds`. */
export const clockColour = (seconds: number) =>
  COLOUR_NAMES[Math.floor(seconds)];

/**
 * The middle of the picture that the `<video>` holds, and the time it belongs
 * to. With `next`, it waits for a picture that is drawn well inside a second,
 * away from the change of the colour, which the video has to play for.
 */
async function frame(page: Page, next: boolean) {
  const { at, bits } = await page.locator("video").evaluate(
    (video: HTMLVideoElement, next) =>
      new Promise<{ at: number; bits: string }>((resolve) => {
        /** Reads the colour of one pixel, each part as there or not. */
        const read = (at: number) => {
          const canvas = document.createElement("canvas");
          canvas.width = 1;
          canvas.height = 1;
          const context = canvas.getContext("2d")!;
          const { videoWidth: width, videoHeight: height } = video;
          context.drawImage(video, width / 2, height / 2, 1, 1, 0, 0, 1, 1);
          const parts = [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
          const bits = parts.map((part) => (part > 127 ? "1" : "0")).join("");
          resolve({ at, bits });
        };
        if (!next) return read(video.currentTime);
        /** Passes over the pictures close to another second. */
        const look: VideoFrameRequestCallback = (_, { mediaTime }) => {
          const part = mediaTime % 1;
          if (part > 0.2 && part < 0.8) read(mediaTime);
          else video.requestVideoFrameCallback(look);
        };
        video.requestVideoFrameCallback(look);
      }),
    next,
  );
  return { at, colour: COLOUR_NAMES[CLOCK_SECONDS.indexOf(bits)] };
}

/** A picture that the playing video draws now, and its time in seconds. */
export const frameWhilePlaying = (page: Page) => frame(page, true);

/** The colour of the picture that the video shows, also while it is paused. */
export const shownColour = async (page: Page) =>
  (await frame(page, false)).colour;
