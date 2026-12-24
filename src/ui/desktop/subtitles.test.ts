// Track 1 in the desktop UI: over the picture, above the panel and under what the
// app has to say (ARCH-10, SUB-35, PLAY-11, ERR-4, ERR-8).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { srtFile } from "../../core/testing/srt-file.ts";
import { panelShown, pass, useFakeTime } from "./testing/hiding-panel.ts";
import { panelElement } from "./testing/locators.ts";
import { renderDesktop } from "./testing/render-desktop.ts";

/** The desktop UI with a video open whose Track 1 holds `srt`, at 1.5 s of it. */
async function renderWithTrack(srt?: string) {
  const harness = await renderDesktop();
  await harness.open("a.mp4", srtFile("a.srt", srt));
  harness.engine.seekTo(1_500);
  return harness;
}

/** The blocks of the Cues on the screen, in the order of the document. */
const cueBlocks = () => [
  ...(page.getByTestId("subtitles").query()?.querySelectorAll("p") ?? []),
];

/** The texts of the Cues on the screen. */
const cueTexts = () => cueBlocks().map((block) => block.textContent);

describe("the subtitles of the desktop UI", () => {
  it("are those of the open video's own Track 1, never of an earlier one's", async () => {
    const harness = await renderWithTrack();
    await expect.poll(cueTexts).toEqual(["Hello"]);

    await harness.open("b.mp4");
    harness.engine.seekTo(1_500);
    await expect.poll(cueTexts).toEqual([]);

    const other = "1\n00:00:01,000 --> 00:00:02,000\nOther\n";
    await harness.open("c.mp4", srtFile("c.srt", other));
    harness.engine.seekTo(1_500);
    await expect.poll(cueTexts).toEqual(["Other"]);
  });
});

/**
 * Lets the size of the panel be observed, which happens once a frame, and the UI
 * follow. Frames go on while the time of the tests is fake.
 */
async function measured(): Promise<void> {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  await tick();
}

/** Where the lowest Cue ends on the screen, from the top of the window. */
const bottomOfText = () => cueBlocks()[0]!.getBoundingClientRect().bottom;

/** Where the panel begins, from the top of the window. */
const topOfPanel = () => panelElement().getBoundingClientRect().top;

/** The room between the box of the lowest Cue and the panel under it. */
const gapAbovePanel = () => topOfPanel() - bottomOfText();

describe("Track 1 and the control panel (PLAY-11)", () => {
  useFakeTime();

  // A 16:9 picture fills 800 by 450 px; 5 % of it is 22.5 px, less than the
  // panel. The room above the panel is the outline: 8 % of the 22.5 px font.
  it("lies above the panel while it is shown, and goes back down with it", async () => {
    await page.viewport(800, 450);
    const harness = await renderWithTrack();
    await measured();
    expect(topOfPanel()).toBeLessThan(427.5);
    expect(gapAbovePanel()).toBeCloseTo(1.8, 0);

    await harness.engine.play();
    await tick();
    await pass(3_000);
    await measured();
    expect(panelShown()).toBe(false);
    expect(bottomOfText()).toBeCloseTo(427.5, 0);

    harness.engine.pause();
    await measured();
    expect(gapAbovePanel()).toBeCloseTo(1.8, 0);
  });

  // With black bars the default distance counts from the picture's edge and the
  // panel from the window's. A narrow window wraps the panel into more rows.
  it("moves only for a panel higher than it, also one that grows", async () => {
    await page.viewport(800, 700);
    await renderWithTrack();
    await measured();
    // 125 px of bar and 5 % of the picture's 450 px are above the panel.
    expect(topOfPanel()).toBeGreaterThan(552.5);
    expect(bottomOfText()).toBeCloseTo(552.5, 0);

    // Here they are 90 px and 9 px, less than the rows of the panel take.
    await page.viewport(320, 360);
    await measured();
    expect(topOfPanel()).toBeLessThan(261);
    // The outline of the 9 px font.
    expect(gapAbovePanel()).toBeCloseTo(0.72, 0);
  });
});

/** The middle of `element` on the screen. */
function centreOf(element: Element): [number, number] {
  const { x, y, width, height } = element.getBoundingClientRect();
  return [x + width / 2, y + height / 2];
}

/** Enough lines of subtitles to reach over the whole of a small window. */
const WALL_OF_TEXT = `1\n00:00:01,000 --> 00:00:02,000\n${"word ".repeat(400)}\n`;

describe("Track 1 among what lies over the picture", () => {
  it("leaves the pointer to the picture", async () => {
    await page.viewport(800, 450);
    await renderWithTrack();
    await measured();

    const hit = document.elementFromPoint(...centreOf(cueBlocks()[0]!));

    const area = page.getByTestId("video-area").element();
    const layer = page.getByTestId("subtitles").element();
    expect(area.contains(hit)).toBe(true);
    expect(layer.contains(hit)).toBe(false);
  });

  it("lies over the picture and under the Notices and the playback failure", async () => {
    await page.viewport(800, 450);
    const harness = await renderWithTrack(WALL_OF_TEXT);
    await harness.open("a.mp4", srtFile("a.srt", WALL_OF_TEXT), "notes.txt");
    harness.engine.seekTo(1_500);
    await expect.element(page.getByRole("status")).toBeVisible();
    await expect.poll(cueBlocks).toHaveLength(1);
    const cue = cueBlocks()[0]!;
    // Lets the test see the Cue where it is: it takes no pointer by itself.
    (cue as HTMLElement).style.pointerEvents = "auto";
    /** Whether `element` is what is seen at its middle, with the Cue there too. */
    const onTop = (element: Element) => {
      const [x, y] = centreOf(element);
      const { left, right, top, bottom } = cue.getBoundingClientRect();
      expect(x > left && x < right && y > top && y < bottom).toBe(true);
      return element.contains(document.elementFromPoint(x, y));
    };

    expect(cue.contains(document.elementFromPoint(100, 100))).toBe(true);
    expect(onTop(page.getByRole("status").element())).toBe(true);

    harness.engine.fail(new Error("decode"));
    await expect.element(page.getByRole("alert")).toBeVisible();
    expect(onTop(page.getByRole("alert").element())).toBe(true);
  });
});
