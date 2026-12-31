// The Subtitles menu of the desktop UI and the items of its two track rows
// (PLAY-13, PLAY-14, PLAY-27, SUB-40).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { settled } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { TRACKS } from "../../core/testing/tracks.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import {
  rowButton,
  rowButtons,
  subtitlesButton,
  subtitlesMenu,
  trackRow,
} from "../shared/testing/subtitles-menu.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import { renderMenu } from "./testing/render-menu.ts";

describe("the Subtitles button", () => {
  it("opens and closes the menu, and says which it is", async () => {
    await renderPlayer();
    await expect
      .element(subtitlesButton)
      .toHaveAttribute("aria-haspopup", "dialog");
    await expect
      .element(subtitlesButton)
      .toHaveAttribute("aria-expanded", "false");
    await expect.element(subtitlesMenu).not.toBeInTheDocument();

    await subtitlesButton.click();

    await expect.element(subtitlesMenu).toBeVisible();
    await expect
      .element(subtitlesButton)
      .toHaveAttribute("aria-expanded", "true");

    await subtitlesButton.click();

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
    await expect
      .element(subtitlesButton)
      .toHaveAttribute("aria-expanded", "false");
  });
});

describe("the row of a track that is not loaded", () => {
  it.each(TRACKS)(
    "has only the item to pick a file, for Track $track (PLAY-27)",
    async ({ track }) => {
      await renderMenu();

      await expect.element(trackRow(track)).toBeVisible();
      expect(rowButtons(track)).toEqual(["Pick file"]);
    },
  );
});

describe("Pick file of a row", () => {
  it.each(TRACKS)(
    "loads the file as Track $track and leaves Track $other (PLAY-14)",
    async ({ track, other }) => {
      const harness = await renderMenu();
      harness.fileAccess.nextPick([srtFile("first.srt")]);

      await rowButton(track, "Pick file").click();

      await expect
        .element(trackRow(track).getByText("first.srt", { exact: true }))
        .toBeVisible();
      expect(harness.track(track).fileName).toBe("first.srt");
      expect(harness.trackOrNull(other)).toBeNull();
      expect(rowButtons(other)).toEqual(["Pick file"]);
      // The dialog for one file (PLAY-27).
      expect(harness.fileAccess.oneFileDialogsShown).toBe(1);
    },
  );
});

/** The text of one row that is the name of a file. */
const fileName = (track: TrackNumber, name: string) =>
  trackRow(track).getByText(name, { exact: true });

/** The desktop UI with the menu open and `first.srt` loaded as `track`. */
async function renderLoaded(track: TrackNumber) {
  const harness = await renderMenu();
  await harness.pickFile(track, srtFile("first.srt"));
  await expect.element(fileName(track, "first.srt")).toBeVisible();
  return harness;
}

describe("Pick file of a loaded row", () => {
  it.each(TRACKS)(
    "replaces the file of Track $track and leaves Track $other",
    async ({ track, other }) => {
      const harness = await renderMenu();
      await harness.pickFile(other, srtFile("stays.srt"));
      await harness.pickFile(track, srtFile("first.srt"));
      harness.fileAccess.nextPick([srtFile("second.srt")]);

      await rowButton(track, "Pick file").click();

      await expect.element(fileName(track, "second.srt")).toBeVisible();
      expect(harness.track(track).fileName).toBe("second.srt");
      await expect.element(fileName(other, "stays.srt")).toBeVisible();
    },
  );

  it.each(TRACKS)(
    "keeps Track $track when the dialog is closed without a choice",
    async ({ track }) => {
      const harness = await renderMenu();
      await harness.pickFile(track, srtFile("first.srt"));
      const loaded = harness.track(track);
      harness.fileAccess.nextPick("cancelled");

      await rowButton(track, "Pick file").click();

      await expect.poll(() => harness.fileAccess.oneFileDialogsShown).toBe(2);
      await settled();
      expect(harness.trackOrNull(track)).toBe(loaded);
      await expect.element(fileName(track, "first.srt")).toBeVisible();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});

describe("Show of a loaded row", () => {
  it.each(TRACKS)(
    "hides Track $track and shows it again, leaving Track $other (SUB-34)",
    async ({ track, other }) => {
      const harness = await renderLoaded(track);
      await harness.pickFile(other, srtFile("stays.srt"));
      harness.engine.seekTo(1_500);
      const show = rowButton(track, "Show");
      await expect.poll(cuesOf(track).texts).toEqual(["Hello"]);
      await expect.element(show).toHaveAttribute("aria-pressed", "true");

      await show.click();

      await expect.element(show).toHaveAttribute("aria-pressed", "false");
      await expect.poll(cuesOf(track).texts).toEqual([]);
      expect(cuesOf(other).texts()).toEqual(["Hello"]);
      await expect
        .element(rowButton(other, "Show"))
        .toHaveAttribute("aria-pressed", "true");

      await show.click();

      await expect.element(show).toHaveAttribute("aria-pressed", "true");
      await expect.poll(cuesOf(track).texts).toEqual(["Hello"]);
    },
  );
});

describe("Font size of a loaded row", () => {
  it.each(TRACKS)(
    "goes one step with each button, on Track $track only (SUB-40)",
    async ({ track, other }) => {
      const harness = await renderLoaded(track);
      await harness.pickFile(other, srtFile("stays.srt"));
      /** The text of one row that writes the font size like this. */
      const size = (of: TrackNumber, text: string) =>
        trackRow(of).getByText(text, { exact: true });
      await expect.element(size(track, "5.0 %")).toBeVisible();

      await rowButton(track, "Increase font size").click();

      await expect.element(size(track, "5.5 %")).toBeVisible();
      expect(read(harness.track(track).fontSizePercent)).toBe(5.5);

      await rowButton(track, "Decrease font size").click();
      await rowButton(track, "Decrease font size").click();

      await expect.element(size(track, "4.5 %")).toBeVisible();
      expect(read(harness.track(track).fontSizePercent)).toBe(4.5);
      await expect.element(size(other, "5.0 %")).toBeVisible();
      expect(read(harness.track(other).fontSizePercent)).toBe(5);
    },
  );
});

describe("Font size at an end of its range", () => {
  it.each([
    [
      1,
      "smallest",
      "Decrease font size",
      "Increase font size",
      2.5,
      2,
      "2.0 %",
    ],
    [
      2,
      "largest",
      "Increase font size",
      "Decrease font size",
      9.5,
      10,
      "10.0 %",
    ],
  ] as const)(
    "keeps the focus on the button of Track %i at the %s size, marked unusable",
    async (track, _end, at, back, before, percent, text) => {
      const harness = await renderLoaded(track);
      harness.app.commands.run({
        id: "sub.set-font-size",
        args: { track, percent: before },
      });
      const button = rowButton(track, at);
      await expect.element(button).toHaveAttribute("aria-disabled", "false");

      await button.click();

      await expect.element(button).toHaveAttribute("aria-disabled", "true");
      // Not `disabled`, which would drop the focus to the page.
      await expect.element(button).not.toHaveAttribute("disabled");
      await expect.element(button).toHaveFocus();
      await userEvent.keyboard("[Enter]");

      await expect.element(fileName(track, text)).toBeVisible();
      expect(read(harness.track(track).fontSizePercent)).toBe(percent);
      await expect.element(button).toHaveFocus();
      await expect
        .element(rowButton(track, back))
        .toHaveAttribute("aria-disabled", "false");
    },
  );
});

describe("Unload of a loaded row", () => {
  it.each(TRACKS)(
    "leaves Track $track with Pick file in focus, and Track $other loaded",
    async ({ track, other }) => {
      const harness = await renderLoaded(track);
      await harness.pickFile(other, srtFile("stays.srt"));
      expect(rowButtons(track)).toEqual([
        "Pick file",
        "Show",
        "Decrease font size",
        "Font size: 5.0 %",
        "Increase font size",
        "Unload",
        "Source frame rate: Not set",
        "Target frame rate: Not set",
        "Decrease subtitle offset",
        "Subtitle offset: +0.0 s",
        "Increase subtitle offset",
        "Reset offset",
        "Encoding: Auto (UTF-8)",
      ]);
      const stays = harness.track(other);

      await rowButton(track, "Unload").click();

      await expect.element(rowButton(track, "Pick file")).toHaveFocus();
      expect(rowButtons(track)).toEqual(["Pick file"]);
      expect(harness.trackOrNull(track)).toBeNull();
      await expect
        .element(fileName(track, "first.srt"))
        .not.toBeInTheDocument();
      await expect.element(subtitlesMenu).toBeVisible();
      expect(harness.trackOrNull(other)).toBe(stays);
      await expect.element(fileName(other, "stays.srt")).toBeVisible();
    },
  );
});
