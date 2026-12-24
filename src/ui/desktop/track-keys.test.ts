// The keys 1 and 2, which show and hide Track 1 and Track 2 (PLAY-15,
// Appendix B), in the running desktop UI.
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import { renderDesktop, renderPlayer } from "./testing/render-desktop.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
} from "./testing/subtitles-menu.ts";

const TRACKS = [
  { track: 1, other: 2, key: "[Digit1]" },
  { track: 2, other: 1, key: "[Digit2]" },
] as const;

/** The desktop UI with a video open whose two tracks have a Cue at 1.5 s. */
async function renderTwoTracks() {
  const harness = await renderPlayer();
  await harness.pickFile(1, srtFile("a.srt"));
  await harness.pickFile(2, srtFile("b.srt"));
  harness.engine.seekTo(1_500);
  return harness;
}

describe("the key of a track", () => {
  it.each(TRACKS)(
    "$key hides Track $track and shows it again, leaving Track $other",
    async ({ track, other, key }) => {
      const harness = await renderTwoTracks();
      await expect.poll(cuesOf(track).texts).toEqual(["Hello"]);

      await userEvent.keyboard(key);

      await expect.poll(cuesOf(track).texts).toEqual([]);
      expect(cuesOf(other).texts()).toEqual(["Hello"]);
      expect(read(harness.track(track).visible)).toBe(false);

      await userEvent.keyboard(key);

      await expect.poll(cuesOf(track).texts).toEqual(["Hello"]);
    },
  );

  it.each(TRACKS)(
    "$key held down toggles Track $track once",
    async ({ track, key }) => {
      const harness = await renderTwoTracks();

      // Down three times, of which the last two are repeats.
      await userEvent.keyboard(key.replace("]", ">3/]"));

      expect(read(harness.track(track).visible)).toBe(false);
    },
  );

  it.each(TRACKS)(
    "$key works with the focus in the Subtitles menu",
    async ({ track, key }) => {
      await renderTwoTracks();
      await subtitlesButton.click();
      await expect.element(rowButton(1, "Pick file")).toHaveFocus();

      await userEvent.keyboard(key);

      await expect
        .element(rowButton(track, "Show"))
        .toHaveAttribute("aria-pressed", "false");
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );

  it.each(["Digit1", "Digit2"])(
    "%s is left to the browser while no video is open",
    async (code) => {
      await renderDesktop();
      const press = new KeyboardEvent("keydown", {
        code,
        bubbles: true,
        cancelable: true,
      });

      document.body.dispatchEvent(press);

      expect(press.defaultPrevented).toBe(false);
    },
  );
});
