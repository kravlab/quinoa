// Cue navigation on the production build, as the real <video> element of the
// browser takes its seeks: a few whole paths with the keys and the buttons.
import type { Page } from "@playwright/test";

import {
  dismiss,
  nextCue,
  previousCue,
  seekBack,
  seekForward,
  toggleTrack,
} from "./fixtures/controls.ts";
import { onPhone } from "./fixtures/device.ts";
import { textFile } from "./fixtures/file-dialog.ts";
import { slider, videoTime } from "./fixtures/player.ts";
import { srt } from "./fixtures/subtitle-text.ts";
import {
  cuesOf,
  openTracks,
  openWithTrack1,
} from "./fixtures/subtitles-menu.ts";
import { expect, test } from "./fixtures/test.ts";

/** Three Cues with gaps between them, in the clip of 5 s. */
const TRACK_1 = textFile(
  "timecode.srt",
  srt([1, 1.5, "One"], [2, 2.5, "Two"], [3, 3.5, "Three"]),
);

/** Waits for the video at `seconds` with these Cues of one track on it. */
async function expectAt(
  page: Page,
  seconds: number,
  track: 1 | 2,
  cues: readonly string[],
) {
  await expect.poll(() => videoTime(page)).toBeCloseTo(seconds, 3);
  await expect(cuesOf(page, track)).toHaveText([...cues]);
}

/** Presses the button of the control panel with exactly this name. */
const press = (name: string) => (page: Page) =>
  page.getByRole("button", { name, exact: true }).click();

/** Presses this key. */
const key = (name: string) => (page: Page) => page.keyboard.press(name);

// A move seeks to 1 ms into its Cue (PLAY-7).
for (const [device, by, previous, start, next] of [
  [
    "keys",
    "Left, Backspace and Right",
    key("ArrowLeft"),
    key("Backspace"),
    key("ArrowRight"),
  ],
  [
    "buttons",
    "the three buttons",
    press("Previous cue"),
    press("Start of current cue"),
    press("Next cue"),
  ],
] as const) {
  test(`moves through the Cues with ${by}`, async ({ page }) => {
    test.skip(
      onPhone() && device === "keys",
      "The mobile UI has no keys (UI-6).",
    );
    await openWithTrack1(page, TRACK_1);

    for (const [move, time, cue] of [
      [next, 1.001, "One"],
      [next, 2.001, "Two"],
      [next, 3.001, "Three"],
      [previous, 2.001, "Two"],
      [previous, 1.001, "One"],
    ] as const) {
      await move(page);
      await expectAt(page, time, 1, [cue]);
    }

    // From the middle of a Cue, and from the gap after one.
    for (const [from, time, cue] of [
      ["1300", 1.001, "One"],
      ["2700", 2.001, "Two"],
    ] as const) {
      await slider(page).fill(from);
      await start(page);
      await expectAt(page, time, 1, [cue]);
    }
    await expect(page.locator("video")).toHaveJSProperty("paused", true);
  });
}

test("follows Track 2 while Track 1 is hidden", async ({ page }) => {
  await openTracks(
    page,
    TRACK_1,
    textFile("second.srt", srt([0.7, 0.9, "Early"], [4, 4.5, "Late"])),
  );
  await dismiss(page);

  await toggleTrack(page, 1);
  await nextCue(page);
  await expectAt(page, 0.701, 2, ["Early"]);
  await nextCue(page);
  await expectAt(page, 4.001, 2, ["Late"]);
  await previousCue(page);
  await expectAt(page, 0.701, 2, ["Early"]);

  // Shown again, Track 1 is followed again.
  await toggleTrack(page, 1);
  await nextCue(page);
  await expectAt(page, 1.001, 1, ["One"]);
});

test("still seeks by 5 s with Ctrl+Left and Ctrl+Right, or their buttons on a phone", async ({
  page,
}) => {
  await openWithTrack1(page, TRACK_1);
  await nextCue(page);
  await expectAt(page, 1.001, 1, ["One"]);

  // Each 5 s reaches an end of the clip, past every Cue on the way.
  await seekForward(page);
  await expectAt(page, 5, 1, []);
  await seekBack(page);
  await expectAt(page, 0, 1, []);
});
