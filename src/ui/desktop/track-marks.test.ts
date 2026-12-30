// The marks on the row of a track for what is wrong with its text, and their
// actions (SUB-7, SUB-14, SUB-18, ERR-4, ERR-10 to ERR-12).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { TRACKS } from "../../core/testing/tracks.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import {
  openList,
  encodingItem,
  encodingList,
} from "../shared/testing/encoding.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import {
  loadBroken,
  markButton,
  marks,
} from "../shared/testing/track-marks.ts";
import { renderMenu } from "./testing/render-menu.ts";

/** Each code a track can have, with what its mark shows (Appendix A). */
const CASES = [
  {
    code: "sub.unparsable",
    role: "alert",
    colour: "rgb(255, 143, 128)",
    text: (file: string, track: TrackNumber) =>
      `No subtitles could be read from “${file}” in Track ${track}. Check that it is an SRT file and is not damaged.`,
    actions: ["Change encoding", "Unload"],
  },
  {
    code: "sub.wrong-encoding",
    role: "status",
    colour: "rgb(255, 216, 61)",
    text: (file: string, track: TrackNumber) =>
      `“${file}” in Track ${track} may have been read in the wrong encoding. If its text looks wrong, choose another one.`,
    actions: ["Change encoding"],
  },
  {
    code: "sub.partly-skipped",
    role: "status",
    colour: "rgb(255, 216, 61)",
    text: (file: string, track: TrackNumber) =>
      `One broken block of “${file}” in Track ${track} was skipped, at line 1.`,
    actions: ["Change encoding"],
  },
] as const;

describe.each(CASES)(
  "the mark of $code",
  ({ code, role, colour, text, actions }) => {
    it.each([
      [1, 2],
      [2, 1],
    ] as const)(
      "stands on the row of Track %i, not of Track %i, with its sign, text and actions",
      async (track, other) => {
        const harness = await renderMenu();

        await loadBroken(harness, track, code);

        const mark = marks(track);
        await expect.element(mark).toBeVisible();
        expect(marks(other).elements()).toHaveLength(0);
        await expect
          .element(
            mark.getByText(text(`track-${track}.srt`, track), { exact: true }),
          )
          .toBeVisible();
        expect(
          mark
            .getByRole("button")
            .elements()
            .map((each) => each.textContent.trim()),
        ).toEqual(actions);
        // The sign of the Notice about the same, in the colour of its level.
        const sign = mark.element().querySelector("svg")!;
        const notice = page.getByRole(role).element();
        expect(sign.querySelector("path")?.getAttribute("d")).toBe(
          notice.querySelector("path")?.getAttribute("d"),
        );
        expect(getComputedStyle(sign).color).toBe(colour);
        // The Notice has told it already: the mark is no alert of its own.
        const row = mark.element().closest('[role="group"]')!;
        expect(row.querySelector('[role="alert"], [role="status"]')).toBeNull();
      },
    );
  },
);

describe("Unload of a mark", () => {
  it.each(TRACKS)(
    "unloads Track $track and leaves Track $other, with the menu still open",
    async ({ track, other }) => {
      const harness = await renderMenu();
      await loadBroken(harness, track, "sub.unparsable");
      await loadBroken(harness, other, "sub.unparsable");
      const stays = harness.track(other);

      await markButton(track, "Unload").click();

      await expect.element(rowButton(track, "Pick file")).toHaveFocus();
      expect(marks(track).elements()).toHaveLength(0);
      expect(harness.trackOrNull(track)).toBeNull();
      expect(harness.track(other)).toBe(stays);
      await expect.element(marks(other)).toBeVisible();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});

describe("Change encoding of a mark", () => {
  it.each(TRACKS)(
    "opens the Encoding list of Track $track, not of Track $other (ERR-12)",
    async ({ track, other }) => {
      const harness = await renderMenu();
      await loadBroken(harness, track, "sub.unparsable");
      await loadBroken(harness, other, "sub.unparsable");

      await markButton(track, "Change encoding").click();

      await expect.element(encodingItem(track, "Auto (UTF-8)")).toHaveFocus();
      expect(encodingList(other).elements()).toHaveLength(0);
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});

describe("a mark about a file that another one with the same problem replaces", () => {
  it("names the new file (ERR-4)", async () => {
    const harness = await renderMenu();
    await loadBroken(harness, 1, "sub.unparsable", "old");
    await expect.element(marks(1)).toMatchTextContent(/“old\.srt”/);

    await loadBroken(harness, 1, "sub.unparsable", "new");

    await expect.element(marks(1)).toMatchTextContent(/“new\.srt”/);
  });
});

/** The warning Notice that names the file of a track. */
const warningAbout = (track: TrackNumber) =>
  page.getByRole("status").filter({ hasText: `track-${track}.srt` });

describe("a new encoding that fixes the text", () => {
  it.each(TRACKS)(
    "takes away the mark and the Notice of Track $track (ERR-4, SUB-44)",
    async ({ track }) => {
      const harness = await renderMenu();
      await loadBroken(harness, track, "sub.wrong-encoding");
      harness.engine.seekTo(1_500);
      await expect.poll(cuesOf(track).texts).toEqual(["Caf\uFFFD"]);
      await expect.element(marks(track)).toBeVisible();
      await expect.element(warningAbout(track)).toBeVisible();

      await openList(track);
      await encodingItem(track, "windows-1252").click();

      await expect.element(marks(track)).not.toBeInTheDocument();
      await expect.element(warningAbout(track)).not.toBeInTheDocument();
      await expect.poll(cuesOf(track).texts).toEqual(["Café"]);
    },
  );
});

describe("a mark whose Notice is closed", () => {
  it.each(TRACKS)("stays on the row of Track $track", async ({ track }) => {
    const harness = await renderMenu();
    await loadBroken(harness, track, "sub.wrong-encoding");

    await warningAbout(track).getByRole("button", { name: "Close" }).click();

    await expect.element(warningAbout(track)).not.toBeInTheDocument();
    // The click beside the menu has closed it.
    await subtitlesButton.click();
    await expect.element(marks(track)).toBeVisible();
  });
});

describe("a mark that goes while one of its buttons has the focus", () => {
  it.each(TRACKS)(
    "leaves the focus on Pick file of Track $track, in the open menu",
    async ({ track }) => {
      const harness = await renderMenu();
      await loadBroken(harness, track, "sub.unparsable");
      // The dialog stays open while the user moves on to the mark.
      const choose = harness.fileAccess.nextPickPending();
      await rowButton(track, "Pick file").click();
      const button = markButton(track, "Unload");
      (button.element() as HTMLElement).focus();
      await expect.element(button).toHaveFocus();

      choose([srtFile("good.srt")]);

      await expect.element(marks(track)).not.toBeInTheDocument();
      await expect.element(rowButton(track, "Pick file")).toHaveFocus();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});
