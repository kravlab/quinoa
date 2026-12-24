// How the tests of the desktop UI get the marks on the rows of the Subtitles
// menu, and find them.
import type { TrackNumber } from "../../../core/subtitles/track-number.ts";
import type { AppHarness } from "../../../core/testing/app-harness.ts";
import { singleByteFile, srtFile } from "../../../core/testing/srt-file.ts";
import { trackRow } from "./subtitles-menu.ts";

/** The marks on the row of a track, one for each of its problems. */
export const marks = (track: TrackNumber) =>
  trackRow(track).getByRole("listitem");

/** The button with this name of a mark of a track, not one of the items. */
export const markButton = (track: TrackNumber, name: string) =>
  marks(track).getByRole("button", { name, exact: true });

/** A file of each code a track can have, named `<name>.srt`. */
export const BROKEN_FILES = {
  "sub.unparsable": (name: string) => srtFile(`${name}.srt`, ""),
  "sub.partly-skipped": (name: string) =>
    srtFile(`${name}.srt`, "junk\n00:00:01,000 --> 00:00:02,000\nHello"),
  // Read as UTF-8 once the detector says so, the é is not valid.
  "sub.wrong-encoding": (name: string) =>
    singleByteFile(`${name}.srt`, "1\n00:00:01,000 --> 00:00:02,000\nCafé\n"),
};

/** Loads the file of `code` named `name` as a track. */
export async function loadBroken(
  harness: AppHarness,
  track: TrackNumber,
  code: keyof typeof BROKEN_FILES,
  name = `track-${track}`,
): Promise<void> {
  harness.charsetDetector.labels =
    code === "sub.wrong-encoding" ? ["utf-8"] : [];
  await harness.pickFile(track, BROKEN_FILES[code](name));
}
