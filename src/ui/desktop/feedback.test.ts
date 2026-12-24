// The feedback message about a change of the Frame rate correction or the
// Subtitle offset, in the desktop UI (SUB-37, SUB-42).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { AppHarness } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import Desktop from "./Desktop.svelte";
import { pass, useFakeTime } from "./testing/hiding-panel.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

/** The message on the screen, also one that a test expects not to be there. */
const messages = () => page.getByTestId("feedback").elements();

/** The texts of the messages on the screen. */
const texts = () => messages().map((each) => each.textContent.trim());

/** Shifts the Subtitle offset of a track and lets the UI follow. */
async function step(harness: AppHarness, track: TrackNumber, ms = 100) {
  harness.app.commands.run({ id: "sub.offset-step", args: { track, ms } });
  await tick();
}

/** The desktop UI with a video open and a file loaded as each track. */
async function renderTwoTracks() {
  const harness = await renderPlayer(100_000);
  await harness.pickFile(1, srtFile("a.srt"));
  await harness.pickFile(2, srtFile("b.srt"));
  return harness;
}

useFakeTime();

describe("the time of the feedback message", () => {
  it("is 2 s (SUB-37)", async () => {
    const harness = await renderTwoTracks();
    await step(harness, 1);

    await pass(1_999);
    expect(texts()).toEqual(["Track 1 offset +0.1 s"]);
    await pass(1);

    expect(texts()).toEqual([]);
  });

  it("begins again with another message, which replaces it (SUB-42)", async () => {
    const harness = await renderTwoTracks();
    await step(harness, 1);
    await pass(1_500);

    await step(harness, 2);
    await pass(1_999);

    expect(texts()).toEqual(["Track 2 offset +0.1 s"]);
    await pass(1);
    expect(texts()).toEqual([]);
  });

  it("begins again with a message equal to the shown one", async () => {
    const harness = await renderTwoTracks();
    await step(harness, 1);
    await pass(1_500);
    // A new file takes the offset back without a message.
    await harness.pickFile(1, srtFile("c.srt"));

    await step(harness, 1);
    await pass(1_999);

    expect(texts()).toEqual(["Track 1 offset +0.1 s"]);
    await pass(1);
    expect(texts()).toEqual([]);
  });
});

describe("the feedback message", () => {
  it("tells the offset of the track that was shifted (SUB-37)", async () => {
    const harness = await renderTwoTracks();
    expect(texts()).toEqual([]);

    await step(harness, 2, -100);

    expect(texts()).toEqual(["Track 2 offset -0.1 s"]);
  });

  it("tells the frame rates of the track (SUB-37)", async () => {
    const harness = await renderTwoTracks();

    harness.app.commands.run({
      id: "sub.set-frame-rate",
      args: { track: 1, side: "source", fps: "25" },
    });
    await tick();

    expect(texts()).toEqual(["Track 1 frame rate 25 → not set"]);
  });

  it.each([
    ["a wide", 900, 500],
    ["a narrow and low", 320, 360],
  ])(
    "is in the centre of the video area and within %s window (SUB-42)",
    async (_window, width, height) => {
      await page.viewport(width, height);
      const harness = await renderTwoTracks();
      harness.app.commands.run({
        id: "sub.set-frame-rate",
        args: { track: 1, side: "source", fps: "59.94" },
      });
      harness.app.commands.run({
        id: "sub.set-frame-rate",
        args: { track: 1, side: "target", fps: "23.976" },
      });
      await tick();

      const box = messages()[0]!.getBoundingClientRect();
      const area = page
        .getByTestId("video-area")
        .element()
        .getBoundingClientRect();

      expect(box.x + box.width / 2).toBeCloseTo(area.x + area.width / 2, 0);
      expect(box.y + box.height / 2).toBeCloseTo(area.y + area.height / 2, 0);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(height);
      const element = messages()[0]!;
      expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);
    },
  );
});

describe("the feedback message of another time", () => {
  it("is not shown by a UI that begins to follow the session after it", async () => {
    const harness = new AppHarness();
    await harness.open("a.mp4");
    await harness.pickFile(1, srtFile("a.srt"));
    await step(harness, 1);

    await render(Desktop, { app: harness.app });

    await expect.element(page.getByRole("slider").first()).toBeVisible();
    expect(texts()).toEqual([]);
    // The next one is new, also for this UI.
    await step(harness, 1);
    expect(texts()).toEqual(["Track 1 offset +0.2 s"]);
  });

  it("goes with its session, and the next one shows none of it", async () => {
    const harness = await renderTwoTracks();
    await step(harness, 1);

    await harness.open("b.mp4");
    await tick();

    expect(texts()).toEqual([]);
  });
});
