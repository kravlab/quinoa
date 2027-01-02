// A picture with pixels that are not square has the shape that its file asks for in the
// engine that converts (PLAY-29).
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import type { LocalFile } from "./local-file.ts";
import {
  h264WithMeasuredPixels,
  h264WithWidePixels,
  matroskaShownAs,
  mpeg2AsFourToThree,
} from "./testing/pixel-shapes.ts";
import { untilShown } from "./testing/shown-colour.ts";
import { shownPixels } from "./testing/test-picture.ts";
import { oldVideoFixture } from "./testing/video-files.ts";
import {
  never,
  reach,
  startConvertingEngine,
} from "./testing/video-harness.ts";
import { barLines } from "./testing/white-bar.ts";

/** An engine that has opened `file`, its `<video>`, and every size that this has had. */
async function open(file: LocalFile) {
  const { engine, container } = startConvertingEngine();
  engine.showIn(container);
  const video = container.querySelector("video")!;
  const sizes: string[] = [];
  /** Notes the size. */
  const note = () => sizes.push(`${video.videoWidth}x${video.videoHeight}`);
  video.addEventListener("loadedmetadata", note);
  video.addEventListener("resize", note);
  await engine.open(file, never());
  return { engine, video, sizes };
}

/**
 * Each way that a file tells the shape, with the size that it then has to be shown in.
 * Chrome makes a picture with narrow pixels higher, so that none is lost.
 */
const files: readonly {
  what: string;
  make: () => Promise<LocalFile>;
  size: readonly [width: number, height: number];
}[] = [
  {
    what: "wide pixels, told by the codec",
    make: () => oldVideoFixture("interlaced-ac3-51.vob"),
    size: [1024, 576],
  },
  {
    what: "narrow pixels, told by the codec",
    make: () => mpeg2AsFourToThree("mpeg2-lpcm.vob"),
    size: [160, 120],
  },
  {
    what: "narrow pixels, told by the container",
    make: () => matroskaShownAs("mpeg4-truehd.mkv", 120, 90),
    size: [160, 120],
  },
  {
    what: "wide pixels of a repackaged picture, told by the codec",
    make: () => h264WithWidePixels("h264-aac.ts"),
    size: [240, 90],
  },
  {
    what: "wide pixels of a repackaged picture, told by their sides",
    make: () => h264WithMeasuredPixels("h264-aac.ts"),
    size: [240, 90],
  },
  {
    what: "narrow pixels of a repackaged picture, told by the container",
    make: () => matroskaShownAs("h264-ac3.mkv", 120, 90),
    size: [160, 120],
  },
];

describe("the shape of a picture in ConvertingEngine", () => {
  it.each(files)("is right for $what", async ({ make, size }) => {
    const { engine, video, sizes } = await open(await make());
    const [width, height] = size;

    await engine.play();
    await reach(engine, ({ timeMs }) => timeMs > 1200);

    // From the first report on, and it does not change on the way.
    expect(new Set(sizes)).toEqual(new Set([`${width}x${height}`]));
    expect(read(engine.playback).pictureSize).toEqual({ width, height });
    // The picture fills all of it: its last pixel is not left empty.
    expect(shownPixels(video).at(-1)).toBe(255);
  });

  it("is the one in which the picture is drawn", async () => {
    const { engine, video } = await open(
      await oldVideoFixture("interlaced-ac3-51.vob"),
    );

    await untilShown(video, () => engine.seekTo(100));

    // The bar is 80 of 720 columns wide, and as high as the picture.
    const lines = barLines(video);
    expect(lines).toHaveLength(576);
    for (const { left, right } of lines) {
      expect(Math.abs(right - left - (80 / 720) * 1024)).toBeLessThan(2);
    }
  });
});
