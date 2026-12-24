// The actions of the Notices about a Subtitle track, each on the track the Notice
// is about (ERR-10 to ERR-12).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { playbackSessionOf } from "../../core/testing/open-video.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

const TRACKS = [
  { track: 1, other: 2 },
  { track: 2, other: 1 },
] as const;

/** The error Notice that names `file`. */
const errorAbout = (file: string) =>
  page.getByRole("alert").filter({ hasText: file });

/** The Encoding item that the open session was last asked to open. */
const encodingRequestOf = (harness: AppHarness) =>
  read(playbackSessionOf(harness).encodingRequest);

/** The desktop UI with both tracks loaded from files without a single Cue. */
async function renderUnparsable() {
  const harness = await renderPlayer();
  await harness.pickFile(1, srtFile("track-1.srt", ""));
  await harness.pickFile(2, srtFile("track-2.srt", ""));
  return harness;
}

describe("Unload of a Notice", () => {
  it.each(TRACKS)(
    "unloads Track $track and leaves Track $other",
    async ({ track, other }) => {
      const harness = await renderUnparsable();
      const stays = harness.track(other);

      await errorAbout(`track-${track}.srt`)
        .getByRole("button", { name: "Unload" })
        .click();

      await expect
        .element(errorAbout(`track-${track}.srt`))
        .not.toBeInTheDocument();
      expect(harness.trackOrNull(track)).toBeNull();
      expect(harness.track(other)).toBe(stays);
      expect(harness.notices).toMatchObject([{ params: { track: other } }]);
    },
  );
});

describe("Change encoding of a Notice", () => {
  it.each(TRACKS)(
    "asks for the Encoding item of Track $track and closes only its Notice",
    async ({ track, other }) => {
      const harness = await renderUnparsable();

      await errorAbout(`track-${track}.srt`)
        .getByRole("button", { name: "Change encoding" })
        .click();

      await expect
        .element(errorAbout(`track-${track}.srt`))
        .not.toBeInTheDocument();
      expect(encodingRequestOf(harness)).toEqual({ track });
      expect(harness.notices).toMatchObject([{ params: { track: other } }]);
    },
  );
});
