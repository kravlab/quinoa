// What the subtitle layer paints, read from a screenshot: the computed style does
// not tell whether the outline has covered a line (SUB-20, SUB-41).
import { expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import { AppHarness } from "../../core/testing/app-harness.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import SubtitleLayer from "./SubtitleLayer.svelte";

/** The pixels of the window as it is painted. */
async function screenPixels(): Promise<ImageData> {
  const base64: string = await page.screenshot({ save: false });
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height);
}

/** How many separate bands of rows hold a pixel of clear green. */
function greenBands({ data, width, height }: ImageData): number {
  let bands = 0;
  let inBand = false;
  for (let row = 0; row < height; row++) {
    let green = false;
    for (let at = row * width * 4; at < (row + 1) * width * 4; at += 4) {
      green ||= data[at]! < 100 && data[at + 1]! > 180 && data[at + 2]! < 100;
    }
    if (green && !inBand) bands += 1;
    inBand = green;
  }
  return bands;
}

// The letters "x" make one band, and the line under them a second one.
it("paints an underline in the colour of its run, not covered by the outline", async () => {
  await page.viewport(800, 450);
  const harness = new AppHarness();
  const text = '<font color="#00ff00"><u>xxxxxxxx</u></font>';
  const srt = `1\n00:00:01,000 --> 00:00:02,000\n${text}\n`;
  await harness.open("a.mp4", srtFile("a.srt", srt));
  harness.engine.seekTo(1_500);
  await render(SubtitleLayer, {
    playbackSession: harness.playbackSession!,
    commands: harness.app.commands,
  });

  await expect.poll(async () => greenBands(await screenPixels())).toBe(2);
});
