// The Subtitle offset of a track in the Subtitles menu of the desktop UI
// (PLAY-13, SUB-31).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { TRACKS } from "../../core/testing/tracks.ts";
import {
  rowButton,
  subtitlesMenu,
  trackRow,
} from "../shared/testing/subtitles-menu.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

/** The text of one row that writes the offset like this. */
const offset = (track: TrackNumber, text: string) =>
  trackRow(track).getByText(text, { exact: true });

describe("the offset buttons of a track", () => {
  it.each(TRACKS)(
    "shift Track $track by 100 ms each and show it, leaving Track $other",
    async ({ track, other }) => {
      const harness = await renderMenuWithTracks();
      await expect.element(offset(track, "+0.0 s")).toBeVisible();

      await rowButton(track, "Increase subtitle offset").click();
      await rowButton(track, "Increase subtitle offset").click();

      await expect.element(offset(track, "+0.2 s")).toBeVisible();
      expect(read(harness.track(track).offsetMs)).toBe(200);

      for (let step = 0; step < 3; step += 1) {
        await rowButton(track, "Decrease subtitle offset").click();
      }

      await expect.element(offset(track, "-0.1 s")).toBeVisible();
      expect(read(harness.track(track).offsetMs)).toBe(-100);
      await expect.element(offset(other, "+0.0 s")).toBeVisible();
      expect(read(harness.track(other).offsetMs)).toBe(0);
    },
  );
});

describe("the offset item after a new file", () => {
  it.each(TRACKS)(
    "shows the reset offset of Track $track, and keeps that of Track $other (SUB-13)",
    async ({ track, other }) => {
      const harness = await renderMenuWithTracks();
      await rowButton(track, "Increase subtitle offset").click();
      await rowButton(other, "Increase subtitle offset").click();

      await harness.pickFile(track, srtFile("new.srt"));

      await expect.element(offset(track, "+0.0 s")).toBeVisible();
      await expect.element(offset(other, "+0.1 s")).toBeVisible();
    },
  );
});

describe("the reset button of an offset", () => {
  it.each(TRACKS)(
    "takes Track $track back to zero, leaving Track $other",
    async ({ track, other }) => {
      const harness = await renderMenuWithTracks();
      await rowButton(track, "Increase subtitle offset").click();
      await rowButton(other, "Decrease subtitle offset").click();

      await rowButton(track, "Reset offset").click();

      await expect.element(offset(track, "+0.0 s")).toBeVisible();
      expect(read(harness.track(track).offsetMs)).toBe(0);
      await expect.element(offset(other, "-0.1 s")).toBeVisible();
      expect(read(harness.track(other).offsetMs)).toBe(-100);
    },
  );

  // Not `disabled`, which would drop the focus to the page and close the menu.
  it.each(TRACKS)(
    "is only marked unusable at zero and keeps the focus, on Track $track",
    async ({ track }) => {
      await renderMenuWithTracks();
      const reset = rowButton(track, "Reset offset");
      await expect.element(reset).toHaveAttribute("aria-disabled", "true");
      await rowButton(track, "Increase subtitle offset").click();
      await expect.element(reset).toHaveAttribute("aria-disabled", "false");

      await reset.click();

      await expect.element(reset).toHaveAttribute("aria-disabled", "true");
      await expect.element(reset).not.toHaveAttribute("disabled");
      await expect.element(reset).toHaveFocus();
      await userEvent.keyboard("[Enter]");

      await expect.element(offset(track, "+0.0 s")).toBeVisible();
      await expect.element(reset).toHaveFocus();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});
