// The Encoding item of a track in the Subtitles menu: its button, and what its
// list offers, marks and does (SUB-5, SUB-6, SUB-39).
import { describe, expect, it } from "vitest";

import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import {
  encodingButton,
  encodingItem,
  encodingList,
  itemNames,
  lookOf,
  marked,
  namesIn,
} from "./testing/encoding.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import { subtitlesButton, subtitlesMenu } from "./testing/subtitles-menu.ts";

/** The groups of SUB-39 in its order, each with its encodings in its order. */
const GROUPS = [
  ["Unicode", "UTF-8", "UTF-16LE", "UTF-16BE"],
  ["Western European", "windows-1252", "ISO-8859-15", "macintosh"],
  ["Central European", "windows-1250", "ISO-8859-2"],
  [
    "Cyrillic",
    "windows-1251",
    "KOI8-R",
    "KOI8-U",
    "ISO-8859-5",
    "IBM866",
    "x-mac-cyrillic",
  ],
  ["Greek", "windows-1253", "ISO-8859-7"],
  ["Chinese Simplified", "GBK", "gb18030"],
  ["Chinese Traditional", "Big5"],
  ["Japanese", "Shift_JIS", "EUC-JP", "ISO-2022-JP"],
  ["Korean", "EUC-KR"],
  ["Arabic", "windows-1256", "ISO-8859-6"],
  ["Baltic", "windows-1257", "ISO-8859-13", "ISO-8859-4"],
  ["Celtic", "ISO-8859-14"],
  ["Hebrew", "windows-1255", "ISO-8859-8-I", "ISO-8859-8"],
  ["Nordic", "ISO-8859-10"],
  ["Romanian", "ISO-8859-16"],
  ["South European", "ISO-8859-3"],
  ["Thai", "windows-874"],
  ["Turkish", "windows-1254"],
  ["Vietnamese", "windows-1258"],
];

/** The desktop UI with the menu open and a UTF-8 file loaded as `track`. */
async function renderLoaded(track: TrackNumber) {
  const harness = await renderPlayer();
  await harness.pickFile(track, srtFile("a.srt"));
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}

describe("the Encoding button of a loaded row", () => {
  it.each([1, 2] as const)(
    "tells the automatic choice of Track %i and that there is a list",
    async (track) => {
      await renderLoaded(track);

      const button = encodingButton(track);
      await expect
        .element(button)
        .toHaveAccessibleName("Encoding: Auto (UTF-8)");
      await expect.element(button).toHaveAttribute("aria-haspopup", "menu");
      await expect.element(button).toHaveAttribute("aria-expanded", "false");
    },
  );

  it.each([1, 2] as const)(
    "tells a manual choice of Track %i by the encoding alone",
    async (track) => {
      const harness = await renderLoaded(track);

      harness.app.commands.run({
        id: "sub.set-encoding",
        args: { track, encoding: "windows-1252" },
      });

      await expect
        .element(encodingButton(track))
        .toHaveAccessibleName("Encoding: windows-1252");
    },
  );
});

describe("the Encoding list", () => {
  it.each([1, 2] as const)(
    "offers Auto first and then the groups of SUB-39, for Track %i",
    async (track) => {
      await renderLoaded(track);
      await expect.element(encodingList(track)).not.toBeInTheDocument();

      await encodingButton(track).click();

      await expect.element(encodingList(track)).toBeVisible();
      await expect
        .element(encodingButton(track))
        .toHaveAttribute("aria-expanded", "true");
      expect(itemNames(track)).toEqual([
        "Auto (UTF-8)",
        ...GROUPS.flatMap(([, ...encodings]) => encodings),
      ]);
      const groups = encodingList(track).getByRole("group").elements();
      expect(groups).toHaveLength(GROUPS.length);
      for (const [index, [name, ...encodings]] of GROUPS.entries()) {
        const group = encodingList(track).getByRole("group", {
          name,
          exact: true,
        });
        expect(group.element()).toBe(groups[index]);
        expect(namesIn(group.element())).toEqual(encodings);
      }

      await encodingButton(track).click();

      await expect.element(encodingList(track)).not.toBeInTheDocument();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );

  it.each([1, 2] as const)(
    "checks Auto while the choice of Track %i is automatic, and marks the encoding it chose as current",
    async (track) => {
      await renderLoaded(track);

      await encodingButton(track).click();

      expect(marked(track, "aria-checked")).toEqual(["Auto (UTF-8)"]);
      expect(marked(track, "aria-current")).toEqual(["UTF-8"]);
      // Told apart by sight too: filled when checked, a look of its own when
      // only current.
      const auto = lookOf(track, "Auto (UTF-8)");
      const current = lookOf(track, "UTF-8");
      const other = lookOf(track, "UTF-16LE");
      expect(auto.backgroundColor).toBe("rgb(255, 216, 61)");
      expect(current).not.toEqual(other);
      expect(current.backgroundColor).not.toBe(auto.backgroundColor);
    },
  );

  it.each([1, 2] as const)(
    "checks a manual choice of Track %i, and names Auto alone",
    async (track) => {
      const harness = await renderLoaded(track);
      harness.app.commands.run({
        id: "sub.set-encoding",
        args: { track, encoding: "windows-1252" },
      });

      await encodingButton(track).click();

      expect(itemNames(track)[0]).toBe("Auto");
      expect(marked(track, "aria-checked")).toEqual(["windows-1252"]);
      expect(marked(track, "aria-current")).toEqual(["windows-1252"]);
      expect(lookOf(track, "windows-1252").backgroundColor).toBe(
        "rgb(255, 216, 61)",
      );
    },
  );
});

describe("a choice in the Encoding list", () => {
  it.each([
    { track: 1, other: 2 },
    { track: 2, other: 1 },
  ] as const)(
    "reads Track $track again in it without a new pick, and Auto goes back; Track $other stays",
    async ({ track, other }) => {
      const harness = await renderPlayer();
      const cue = "1\n00:00:01,000 --> 00:00:02,000\nCafé\n";
      await harness.pickFile(track, srtFile("a.srt", cue));
      await harness.pickFile(other, srtFile("b.srt", cue));
      harness.engine.seekTo(1_500);
      await subtitlesButton.click();
      await expect.poll(cuesOf(track).texts).toEqual(["Café"]);
      const pickedFiles = harness.fileAccess.oneFileDialogsShown;
      await encodingButton(track).click();

      await encodingItem(track, "windows-1252").click();

      // The two bytes of the é, each read as a character of its own.
      await expect.poll(cuesOf(track).texts).toEqual(["CafÃ©"]);
      expect(cuesOf(other).texts()).toEqual(["Café"]);
      await expect.element(encodingList(track)).not.toBeInTheDocument();
      await expect.element(subtitlesMenu).toBeVisible();
      await expect.element(encodingButton(track)).toHaveFocus();
      await expect
        .element(encodingButton(track))
        .toHaveAccessibleName("Encoding: windows-1252");
      await expect
        .element(encodingButton(other))
        .toHaveAccessibleName("Encoding: Auto (UTF-8)");

      await encodingButton(track).click();
      await encodingItem(track, "Auto").click();

      await expect.poll(cuesOf(track).texts).toEqual(["Café"]);
      await expect
        .element(encodingButton(track))
        .toHaveAccessibleName("Encoding: Auto (UTF-8)");
      await expect.element(encodingButton(track)).toHaveFocus();
      expect(harness.fileAccess.oneFileDialogsShown).toBe(pickedFiles);
    },
  );
});
