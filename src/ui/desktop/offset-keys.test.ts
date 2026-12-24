// The keys Z and X, which shift the Subtitle offset of Track 1, and of Track 2
// with Shift (SUB-33, Appendix B), in the running desktop UI.
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { renderDesktop, renderPlayer } from "./testing/render-desktop.ts";

/** The desktop UI with a video open and a file loaded as each track. */
async function renderTwoTracks() {
  const harness = await renderPlayer();
  await harness.pickFile(1, srtFile("a.srt"));
  await harness.pickFile(2, srtFile("b.srt"));
  return harness;
}

/** The offsets of Track 1 and Track 2. */
const offsets = (harness: AppHarness) =>
  ([1, 2] as const).map((track) => read(harness.track(track).offsetMs));

describe("the offset keys", () => {
  it.each([
    ["[KeyZ]", [-100, 0]],
    ["[KeyX]", [100, 0]],
    ["{Shift>}[KeyZ]{/Shift}", [0, -100]],
    ["{Shift>}[KeyX]{/Shift}", [0, 100]],
  ])("%s shifts its track only", async (key, expected) => {
    const harness = await renderTwoTracks();

    await userEvent.keyboard(key);

    expect(offsets(harness)).toEqual(expected);
  });

  it.each([
    ["[KeyX>3/]", [300, 0]],
    ["{Shift>}[KeyZ>3/]{/Shift}", [0, -300]],
  ])("%s, held, steps again with every repeat", async (key, expected) => {
    const harness = await renderTwoTracks();

    await userEvent.keyboard(key);

    expect(offsets(harness)).toEqual(expected);
  });

  it.each(["KeyZ", "KeyX"])(
    "leave Ctrl+%s to the browser and change nothing",
    async (code) => {
      const harness = await renderTwoTracks();
      const press = new KeyboardEvent("keydown", {
        code,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });

      document.body.dispatchEvent(press);

      expect(press.defaultPrevented).toBe(false);
      expect(offsets(harness)).toEqual([0, 0]);
    },
  );

  it.each(["KeyZ", "KeyX"])(
    "leave %s to the browser while no video is open",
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
