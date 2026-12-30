// The source and target frame rate lists of a track in the Subtitles menu of the
// desktop UI (PLAY-13, PLAY-27, SUB-28).
import { describe, expect, it } from "vitest";

import { read } from "../../core/observable.ts";
import type { FrameRateSide } from "../../core/subtitles/frame-rate.ts";
import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { TRACKS } from "../../core/testing/tracks.ts";
import {
  chooseFrameRate,
  frameRateButton,
  frameRateList,
  frameRateOption,
  frameRateText,
  SIDES,
} from "../shared/testing/frame-rate.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

describe("a frame rate list of a track", () => {
  it.each(TRACKS.flatMap((track) => SIDES.map((side) => ({ ...track, side }))))(
    "sets the $side frame rate of Track $track only, and closes",
    async ({ track, other, side }) => {
      const harness = await renderMenuWithTracks();
      const button = frameRateButton(track, side);
      await expect
        .element(button)
        .toHaveTextContent(frameRateText(side, "Not set"));

      await chooseFrameRate(track, side, "23.976");

      await expect
        .element(button)
        .toHaveTextContent(frameRateText(side, "23.976"));
      await expect.element(button).toHaveFocus();
      await expect.element(button).toHaveAttribute("aria-expanded", "false");
      await expect.element(frameRateList(track, side)).not.toBeInTheDocument();
      expect(read(harness.track(track).frameRates)[side]).toBe("23.976");
      expect(read(harness.track(other).frameRates)).toEqual({
        source: null,
        target: null,
      });
    },
  );

  it.each(SIDES)("unsets the %s frame rate with Not set", async (side) => {
    const harness = await renderMenuWithTracks();
    await chooseFrameRate(1, side, "25");

    await chooseFrameRate(1, side, "Not set");

    await expect
      .element(frameRateButton(1, side))
      .toHaveTextContent(frameRateText(side, "Not set"));
    expect(read(harness.track(1).frameRates)[side]).toBeNull();
  });
});

describe("the frame rate items after a new file", () => {
  it.each(TRACKS)(
    "show both unset for Track $track, and keep those of Track $other (SUB-13)",
    async ({ track, other }) => {
      const harness = await renderMenuWithTracks();
      for (const side of SIDES) {
        await chooseFrameRate(track, side, "25");
        await chooseFrameRate(other, side, "30");
      }

      await harness.pickFile(track, srtFile("new.srt"));

      for (const side of SIDES) {
        await expect
          .element(frameRateButton(track, side))
          .toHaveTextContent(frameRateText(side, "Not set"));
        await expect
          .element(frameRateButton(other, side))
          .toHaveTextContent(frameRateText(side, "30"));
      }
    },
  );
});

/** The names of the items of an open list, and of the checked ones. */
function itemsOf(track: TrackNumber, side: FrameRateSide) {
  const list = frameRateList(track, side).element();
  /** The names of the list's items that match the selector. */
  const names = (selector: string) =>
    [...list.querySelectorAll(selector)].map((item) => item.textContent.trim());
  return {
    all: names('[role="menuitemradio"]'),
    checked: names('[aria-checked="true"]'),
  };
}

describe("the open frame rate list", () => {
  it.each(SIDES)(
    "of the %s side has Not set first and then every frame rate, the picked one checked (SUB-28)",
    async (side) => {
      await renderMenuWithTracks();
      await frameRateButton(2, side).click();

      expect(itemsOf(2, side)).toEqual({
        all: [
          "Not set",
          "23.976",
          "24",
          "25",
          "29.97",
          "30",
          "50",
          "59.94",
          "60",
        ],
        checked: ["Not set"],
      });

      await frameRateOption(2, side, "29.97").click();
      await frameRateButton(2, side).click();

      expect(itemsOf(2, side).checked).toEqual(["29.97"]);
    },
  );
});
