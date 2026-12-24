// Quinoa's own subtitle layer on its own: what it draws of Track 1, where and in
// which style (ARCH-10, SUB-36, SUB-41).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import { read } from "../../core/observable.ts";
import type { PictureSize } from "../../core/player-engine.ts";
import { NAMED_COLOURS } from "../../core/subtitles/srt/named-colours.ts";
import { AppHarness } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import SubtitleLayer from "./SubtitleLayer.svelte";

/**
 * The layer over a video whose Track 1 holds `srt`, at 1.5 s of it; its picture
 * is 1920 by 1080 unless another size is given.
 */
async function renderLayer(srt: string, pictureSize?: PictureSize | null) {
  const harness = new AppHarness();
  if (pictureSize !== undefined) {
    harness.nextOpen({ durationMs: 10_000, pictureSize });
  }
  await harness.open("a.mp4", srtFile("a.srt", srt));
  const playbackSession = harness.playbackSession!;
  const screen = await render(SubtitleLayer, { playbackSession });
  harness.engine.seekTo(1_500);
  return { harness, screen };
}

/** The blocks of the Cues on the screen, in the order of the document. */
const cueBlocks = () => [
  ...page.getByTestId("subtitles").element().querySelectorAll("p"),
];

/** The texts of the Cues on the screen, in the order of the document. */
const cueTexts = () => cueBlocks().map((block) => block.textContent);

/** An SRT block from `start` to `end`, in whole seconds. */
const block = (start: number, end: number, text: string) =>
  `1\n00:00:0${start},000 --> 00:00:0${end},000\n${text}\n\n`;

describe("the Active Cues of Track 1", () => {
  it("are on the screen while they are active, and only then", async () => {
    const { harness } = await renderLayer(
      block(1, 2, "Hello") + block(3, 4, "World"),
    );

    await expect.poll(cueTexts).toEqual(["Hello"]);
    harness.engine.seekTo(2_500);
    await expect.poll(cueTexts).toEqual([]);
    harness.engine.seekTo(3_500);
    await expect.poll(cueTexts).toEqual(["World"]);
  });

  it("are stacked in model order from the bottom up, and move down as they end (SUB-35)", async () => {
    const { harness } = await renderLayer(
      block(1, 2, "first") + block(1, 5, "second") + block(1, 5, "third"),
    );
    await expect.poll(cueTexts).toEqual(["first", "second", "third"]);
    const [first, second, third] = cueBlocks().map((cue) =>
      cue.getBoundingClientRect(),
    );
    expect(second!.bottom).toBeLessThanOrEqual(first!.top);
    expect(third!.bottom).toBeLessThanOrEqual(second!.top);

    harness.engine.seekTo(3_000);

    await expect.poll(cueTexts).toEqual(["second", "third"]);
    expect(cueBlocks()[0]!.getBoundingClientRect().bottom).toBe(first!.bottom);
  });
});

/** The boxes that the text of the first Cue takes, one or more for each line. */
function textBoxes(): DOMRect[] {
  const range = document.createRange();
  range.selectNodeContents(cueBlocks()[0]!);
  return [...range.getClientRects()];
}

/** The font size of the first run on the screen, in CSS px. */
const fontSize = () =>
  parseFloat(getComputedStyle(cueBlocks()[0]!.querySelector("span")!).fontSize);

/** Where the lowest Cue ends on the screen, from the top of the window. */
const bottomOfText = () => cueBlocks()[0]!.getBoundingClientRect().bottom;

/** The sides of the widest of the lines of the first Cue. */
function sidesOfText(): { left: number; right: number } {
  const boxes = textBoxes();
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    right: Math.max(...boxes.map((box) => box.right)),
  };
}

/** The width of the widest line of the first Cue. */
const textWidth = () => sidesOfText().right - sidesOfText().left;

/** The middle of the text of the first Cue, from the left of the window. */
const centreOfText = () => (sidesOfText().left + sidesOfText().right) / 2;

describe("the size and place of Track 1", () => {
  // The picture is 16:9 and 800 by 450 px, with bars of 125 px above and below.
  it("follow the picture, not the window, with bars above and below it (SUB-36, SUB-41)", async () => {
    await page.viewport(800, 700);
    await renderLayer(block(1, 2, "Hello"));
    await expect.poll(cueTexts).toEqual(["Hello"]);

    expect(fontSize()).toBeCloseTo(22.5, 1);
    expect(bottomOfText()).toBeCloseTo(552.5, 0);
    expect(centreOfText()).toBeCloseTo(400, 0);
  });

  it("are not drawn while the size of the picture is not known", async () => {
    const { harness } = await renderLayer(block(1, 2, "Hello"), null);
    expect(read(harness.track1!.activeCues)).toHaveLength(1);
    expect(cueTexts()).toEqual([]);

    harness.engine.resizePicture({ width: 640, height: 480 });

    await expect.poll(cueTexts).toEqual(["Hello"]);
  });

  // The picture is 4:3 and 800 by 600 px, with bars of 200 px at the sides, so
  // lines of 720 px at most lie between 240 and 960.
  it.each([
    ["a long line", "word ".repeat(60).trim()],
    ["one very long word", "a".repeat(200)],
  ])(
    "wraps %s within nine tenths of the picture, with bars at its sides",
    async (_what, text) => {
      await page.viewport(1_200, 600);
      await renderLayer(block(1, 2, text), { width: 640, height: 480 });
      await expect.poll(cueTexts).toEqual([text]);

      const boxes = textBoxes();
      expect(
        new Set(boxes.map((box) => Math.round(box.top))).size,
      ).toBeGreaterThan(1);
      const { left, right } = sidesOfText();
      expect(left).toBeGreaterThanOrEqual(240);
      expect(right).toBeLessThanOrEqual(960);
      expect(right - left).toBeGreaterThan(650);
      expect(centreOfText()).toBeCloseTo(600, -1);
      expect(fontSize()).toBeCloseTo(30, 1);
      expect(bottomOfText()).toBeCloseTo(570, 0);
    },
  );

  it("follow a change of the window's size and of the picture's size", async () => {
    await page.viewport(800, 700);
    const { harness } = await renderLayer(block(1, 2, "word ".repeat(40)));
    await expect.poll(fontSize).toBeCloseTo(22.5, 1);

    // The 16:9 picture is now 1066.67 by 600 px, with bars at its sides only.
    await page.viewport(1_200, 600);
    await expect.poll(fontSize).toBeCloseTo(30, 1);
    expect(bottomOfText()).toBeCloseTo(570, 0);
    expect(textWidth()).toBeGreaterThan(890);
    expect(textWidth()).toBeLessThanOrEqual(960);

    // A 3:1 picture is 1200 by 400 px, with bars of 100 px above and below.
    harness.engine.resizePicture({ width: 900, height: 300 });
    await expect.poll(fontSize).toBeCloseTo(20, 1);
    expect(bottomOfText()).toBeCloseTo(480, 0);
    expect(centreOfText()).toBeCloseTo(600, -1);
  });
});

describe("Track 1 over a covered bottom of the video area (PLAY-11)", () => {
  // The text ends 147.5 px above the window's edge by itself: the bar of 125 px
  // and 5 % of the picture. The cover counts from the window's edge, and the
  // outline of 1.8 px around the letters clears it too.
  it("stays where it is under a lower cover, and clears a higher one", async () => {
    await page.viewport(800, 700);
    const { screen } = await renderLayer(block(1, 2, "Hello"));
    await expect.poll(cueTexts).toEqual(["Hello"]);

    await screen.rerender({ coveredBottom: 100 });
    expect(bottomOfText()).toBeCloseTo(552.5, 0);

    await screen.rerender({ coveredBottom: 200 });
    expect(bottomOfText()).toBeCloseTo(498.2, 0);

    await screen.rerender({ coveredBottom: 0 });
    expect(bottomOfText()).toBeCloseTo(552.5, 0);
  });
});

/** The colour that the browser itself computes for the CSS name. */
function colourOfName(name: string): string {
  const probe = document.createElement("span");
  probe.style.color = name;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

/** How each run of the first Cue looks, by its text. */
function runStyles(): Record<string, string[]> {
  const runs = [...cueBlocks()[0]!.querySelectorAll("span")];
  return Object.fromEntries(
    runs.map((run) => {
      const { fontStyle, fontWeight, textDecorationLine, color } =
        getComputedStyle(run);
      return [
        run.textContent,
        [fontStyle, fontWeight, textDecorationLine, color],
      ];
    }),
  );
}

describe("the style of Track 1", () => {
  // At 22.5 px an outline of 8 % on each side is 1.8 px: black copies of the
  // text, moved that far to eight sides and painted behind it.
  it("is white with a black outline, system-ui and no box (SUB-41)", async () => {
    await page.viewport(800, 700);
    await renderLayer(block(1, 2, "Hello"));
    await expect.poll(cueBlocks).toHaveLength(1);
    const layer = page.getByTestId("subtitles").element();
    const run = getComputedStyle(cueBlocks()[0]!.querySelector("span")!);

    expect(run.fontFamily).toBe("system-ui, sans-serif");
    expect(run.color).toBe("rgb(255, 255, 255)");
    const copies = [
      ...run.textShadow.matchAll(
        /rgb\(0, 0, 0\) (-?[\d.]+)px (-?[\d.]+)px 0px/g,
      ),
    ].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
    for (const { x, y } of copies) {
      expect(Math.hypot(x, y)).toBeCloseTo(1.8, 1);
    }
    const sides = copies.map(
      ({ x, y }) => (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8,
    );
    expect(sides.sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const backgrounds = [layer, ...layer.querySelectorAll("*")].map(
      (element) => getComputedStyle(element).backgroundColor,
    );
    expect(new Set(backgrounds)).toEqual(new Set(["rgba(0, 0, 0, 0)"]));
  });

  it("shows each run in its own italic, bold, underline and colour", async () => {
    await renderLayer(
      block(
        1,
        2,
        'plain<i>italic</i><b>bold</b><u>underline</u><font color="#f00">red</font>',
      ),
    );
    await expect.poll(cueBlocks).toHaveLength(1);

    const white = "rgb(255, 255, 255)";
    expect(runStyles()).toEqual({
      plain: ["normal", "400", "none", white],
      italic: ["italic", "400", "none", white],
      bold: ["normal", "700", "none", white],
      underline: ["normal", "400", "underline", white],
      red: ["normal", "400", "none", "rgb(255, 0, 0)"],
    });
  });

  it("shows the text as it is: its line breaks, and markup as text", async () => {
    // The entities are decoded after the tags, so "<img src=x>" is the text.
    await renderLayer(block(1, 2, "Hel<i>lo</i>\n&lt;img src=x&gt;"));
    await expect.poll(cueBlocks).toHaveLength(1);
    const [cue] = cueBlocks();

    expect(cue!.innerText).toBe("Hello\n<img src=x>");
    expect(cue!.querySelector("img")).toBeNull();
  });

  it("gives every CSS named colour the colour the browser gives that name (SUB-21)", async () => {
    const names = Object.keys(NAMED_COLOURS);
    const lines = names.map((name) => `<font color="${name}">${name}</font>`);
    await renderLayer(block(1, 2, lines.join("\n")));
    await expect.poll(cueBlocks).toHaveLength(1);

    const drawn = [...cueBlocks()[0]!.querySelectorAll("span")]
      .filter((run) => run.textContent.trim() !== "")
      .map((run) => [run.textContent, getComputedStyle(run).color]);

    expect(drawn).toEqual(names.map((name) => [name, colourOfName(name)]));
  });
});
