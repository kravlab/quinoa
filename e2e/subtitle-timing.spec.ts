// Frame rate correction, Subtitle offset and the message about their changes, on
// the production build with the real engine: a few whole paths through them.
import type { Page } from "@playwright/test";

import { dismiss, stepSubtitleOffset } from "./fixtures/controls.ts";
import { textFile } from "./fixtures/file-dialog.ts";
import { slider } from "./fixtures/player.ts";
import { boxOf, srt } from "./fixtures/subtitle-text.ts";
import {
  cuesOf,
  openMenu,
  openTracks,
  openWithTrack1,
  rowButton,
  trackRow,
} from "./fixtures/subtitles-menu.ts";
import { expect, test } from "./fixtures/test.ts";

/** The message about the last change. */
const feedback = (page: Page) => page.getByTestId("feedback");

/** How long the message stays (SUB-37), less the rounding of two clocks. */
const SHOWN_MS = 1_900;

/** The text of a track's row that shows its Subtitle offset. */
const offsetValue = (page: Page, track: 1 | 2) =>
  trackRow(page, track).getByText(/^[+-]\d+\.\d{1,3} s$/);

test("changes the Subtitle offset of each track by 0.1 s with its own keys, or buttons on a phone, and says so for 2 s", async ({
  page,
}) => {
  // The video is paused at 0 s: the Cue of Track 1 starts one step later.
  await openTracks(
    page,
    textFile("timecode.srt", srt([0.1, 6, "Bottom text"])),
    textFile("second.srt", srt([0, 6, "Top text"])),
  );
  await dismiss(page);
  await expect(cuesOf(page, 1)).toHaveCount(0);
  await expect(cuesOf(page, 2)).toHaveText(["Top text"]);

  for (const [track, way, message, track1, track2] of [
    [1, "earlier", "Track 1 offset -0.1 s", ["Bottom text"], ["Top text"]],
    [1, "later", "Track 1 offset +0.0 s", [], ["Top text"]],
    [1, "later", "Track 1 offset +0.1 s", [], ["Top text"]],
    [2, "later", "Track 2 offset +0.1 s", [], []],
    [2, "earlier", "Track 2 offset +0.0 s", [], ["Top text"]],
  ] as const) {
    await stepSubtitleOffset(page, track, way);
    // One message at a time: the new one takes the place of the old one.
    await expect(feedback(page)).toHaveText([message]);
    await expect(cuesOf(page, 1)).toHaveText([...track1]);
    await expect(cuesOf(page, 2)).toHaveText([...track2]);
  }

  const pressed = Date.now();
  await stepSubtitleOffset(page, 2, "earlier");
  await expect(feedback(page)).toHaveText(["Track 2 offset -0.1 s"]);
  await expect(feedback(page)).toHaveCount(0);
  expect(Date.now() - pressed).toBeGreaterThan(SHOWN_MS);
});

test("changes the Subtitle offset of a track with the buttons of the menu and resets it", async ({
  page,
}) => {
  await openTracks(
    page,
    textFile("timecode.srt", srt([0.1, 6, "Bottom text"])),
    textFile("second.srt", srt([0, 6, "Top text"])),
  );
  const reset = rowButton(page, 1, "Reset offset");
  await expect(offsetValue(page, 1)).toHaveText("+0.0 s");
  await expect(reset).toBeDisabled();
  await expect(cuesOf(page, 1)).toHaveCount(0);

  await rowButton(page, 1, "Decrease subtitle offset").click();
  await expect(offsetValue(page, 1)).toHaveText("-0.1 s");
  await expect(offsetValue(page, 2)).toHaveText("+0.0 s");
  await expect(cuesOf(page, 1)).toHaveText(["Bottom text"]);
  await expect(feedback(page)).toHaveText("Track 1 offset -0.1 s");

  await rowButton(page, 1, "Increase subtitle offset").click();
  await rowButton(page, 1, "Increase subtitle offset").click();
  await expect(offsetValue(page, 1)).toHaveText("+0.1 s");
  await expect(cuesOf(page, 1)).toHaveCount(0);

  await rowButton(page, 1, "Decrease subtitle offset").click();
  await rowButton(page, 1, "Decrease subtitle offset").click();
  await expect(cuesOf(page, 1)).toHaveText(["Bottom text"]);
  await reset.click();
  await expect(offsetValue(page, 1)).toHaveText("+0.0 s");
  await expect(cuesOf(page, 1)).toHaveCount(0);
});

test("shifts the Cues of a track by the Subtitle offset typed in the menu", async ({
  page,
}) => {
  // The video is paused at 0 s. 23.25 s earlier, the Cue of Track 1 is on from
  // 0 to 0.04 s. With one decimal of the offset it is not: from 0.05 s with
  // -23.2, and over before 0 s with -23.3.
  await openTracks(
    page,
    textFile("timecode.srt", srt([23.25, 23.29, "Bottom text"])),
    textFile("second.srt", srt([0, 6, "Top text"])),
  );
  await expect(offsetValue(page, 1)).toHaveText("+0.0 s");
  await expect(cuesOf(page, 2)).toHaveText(["Top text"]);
  await expect(cuesOf(page, 1)).toHaveCount(0);

  await rowButton(page, 1, "Subtitle offset: +0.0 s").click();
  const field = trackRow(page, 1).getByRole("textbox", {
    name: "Subtitle offset",
  });
  // Not `fill`, which replaces the text also when it is not selected.
  await page.keyboard.type("-23.25");
  await expect(field).toHaveValue("-23.25");
  await expect(cuesOf(page, 1)).toHaveCount(0);
  await page.keyboard.press("Enter");

  await expect(cuesOf(page, 1)).toHaveText(["Bottom text"]);
  await expect(offsetValue(page, 1)).toHaveText("-23.25 s");
  await expect(feedback(page)).toHaveText("Track 1 offset -23.25 s");
  // The menu is still open, and Track 2 is as it was.
  await expect(offsetValue(page, 2)).toHaveText("+0.0 s");
  await expect(cuesOf(page, 2)).toHaveText(["Top text"]);
});

/** The button of one frame rate item of Track 1. */
const rateButton = (page: Page, side: "Source" | "Target") =>
  trackRow(page, 1).getByRole("button", {
    name: new RegExp(`^${side} frame rate: `),
  });

/** The items of the open list of one frame rate item of Track 1. */
const rates = (page: Page, side: "Source" | "Target") =>
  trackRow(page, 1)
    .getByRole("menu", { name: `${side} frame rate` })
    .getByRole("menuitemradio");

/** Opens a frame rate list of Track 1 and chooses the item of this name. */
async function chooseRate(page: Page, side: "Source" | "Target", name: string) {
  await rateButton(page, side).click();
  await rates(page, side).getByText(name, { exact: true }).click();
  await expect(rateButton(page, side)).toHaveText(
    `${side} frame rate: ${name}`,
  );
}

test("moves the Cues of a track once both frame rates are picked", async ({
  page,
}) => {
  // The video is paused at 2.5 s. A time of the file becomes time × source /
  // target, here × 25 / 30: "Earlier" moves from 1 to 2.6 s to 0.833 to
  // 2.167 s, so it is over, and "Later" moves from 2.7 s to 2.25 s, so it is on.
  await openTracks(
    page,
    textFile("timecode.srt", srt([1, 2.6, "Earlier"], [2.7, 6, "Later"])),
    textFile("second.srt", srt([0, 6, "Top text"])),
  );
  await slider(page).fill("2500");
  await openMenu(page);
  await expect(cuesOf(page, 1)).toHaveText(["Earlier"]);

  for (const side of ["Source", "Target"] as const) {
    await rateButton(page, side).click();
    await expect(rates(page, side).first()).toHaveText("Not set");
    await expect(rates(page, side).first()).toBeChecked();
    await rateButton(page, side).click();
    await expect(rates(page, side)).toHaveCount(0);
  }

  await chooseRate(page, "Source", "25");
  await expect(feedback(page)).toHaveText("Track 1 frame rate 25 → not set");
  await expect(cuesOf(page, 1)).toHaveText(["Earlier"]);

  await chooseRate(page, "Target", "30");
  await expect(feedback(page)).toHaveText("Track 1 frame rate 25 → 30");
  await expect(cuesOf(page, 1)).toHaveText(["Later"]);
  await expect(cuesOf(page, 2)).toHaveText(["Top text"]);

  await chooseRate(page, "Source", "Not set");
  await expect(cuesOf(page, 1)).toHaveText(["Earlier"]);
});

test("shows the message in the centre of the video and lets clicks through", async ({
  page,
}) => {
  await openWithTrack1(
    page,
    textFile("timecode.srt", srt([3, 4, "Not yet on the screen"])),
  );
  const video = await boxOf(page.locator("video"));

  await stepSubtitleOffset(page, 1, "later");
  const message = await boxOf(feedback(page));
  const x = message.x + message.width / 2;
  const y = message.y + message.height / 2;
  expect(x).toBeCloseTo(video.x + video.width / 2, 0);
  expect(y).toBeCloseTo(video.y + video.height / 2, 0);

  // Restarts the 2 s, so that the message is still there for the click.
  await stepSubtitleOffset(page, 1, "later");
  // In an object, or the call would wait for the click itself.
  const clicked = await page.evaluateHandle(() => ({
    target: new Promise<string>((resolve) => {
      addEventListener(
        "click",
        (event) => resolve((event.target as Element).tagName),
        { capture: true, once: true },
      );
    }),
  }));
  await page.mouse.click(x, y);
  expect(await clicked.evaluate(({ target }) => target)).toBe("VIDEO");
  await expect(feedback(page)).toBeVisible();
});
