// The Subtitles menu of a video that is opened with the tracks remembered of it
// (STORE-4, STORE-7, STORE-8).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import type { VideoState } from "../../core/records.ts";
import { srtBytes } from "../../core/testing/srt-file.ts";
import { recordOf, storeVideo } from "../../core/testing/stored-video.ts";
import { rememberedTrack } from "../../core/testing/tracks-harness.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
  trackRow,
} from "../shared/testing/subtitles-menu.ts";
import { marks } from "../shared/testing/track-marks.ts";
import { renderDesktop } from "./testing/render-desktop.ts";

/**
 * The desktop UI with the Subtitles menu of a video open that was left with
 * these tracks; no subtitle file is picked.
 */
async function renderRemembered(tracks: VideoState["tracks"]) {
  const harness = await renderDesktop();
  await storeVideo(harness.storage, recordOf("Episode 1.mp4", { tracks }));
  await harness.open("Episode 1.mp4");
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}

describe("a video opened with remembered tracks", () => {
  it("shows the rows of the tracks as they were left", async () => {
    await renderRemembered({
      1: rememberedTrack({
        fileName: "one.srt",
        encoding: "windows-1252",
        frameRates: { source: "25", target: "23.976" },
        offsetMs: -1300,
        fontSizePercent: 7.5,
        visible: false,
      }),
      2: rememberedTrack({
        fileName: "two.srt",
        offsetMs: 200,
        fontSizePercent: 3,
      }),
    });

    for (const [track, shown, texts] of [
      [
        1,
        "false",
        [
          "one.srt",
          "Encoding: windows-1252",
          "Source frame rate: 25",
          "Target frame rate: 23.976",
          "-1.3 s",
          "7.5 %",
        ],
      ],
      [
        2,
        "true",
        [
          "two.srt",
          "Encoding: Auto (UTF-8)",
          "Source frame rate: Not set",
          "Target frame rate: Not set",
          "+0.2 s",
          "3.0 %",
        ],
      ],
    ] as const) {
      for (const text of texts) {
        await expect
          .element(trackRow(track).getByText(text, { exact: true }))
          .toBeVisible();
      }
      await expect
        .element(rowButton(track, "Show"))
        .toHaveAttribute("aria-pressed", shown);
    }
  });

  it("shows a problem of a track as its mark, with no Notice", async () => {
    const harness = await renderRemembered({
      1: null,
      2: rememberedTrack({
        fileName: "two.srt",
        bytes: srtBytes("junk\n00:00:01,000 --> 00:00:02,000\nHello"),
      }),
    });

    const text =
      "One broken block of “two.srt” in Track 2 was skipped, at line 1.";
    await expect
      .element(marks(2).getByText(text, { exact: true }))
      .toBeVisible();
    expect(harness.notices).toEqual([]);
    expect(page.getByRole("alert").elements()).toEqual([]);
    expect(page.getByRole("status").elements()).toEqual([]);
  });
});
