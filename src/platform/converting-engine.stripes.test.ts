// An interlaced picture has no stripes in the engine that converts, and any other one
// stays as it is (PLAY-29).
import { describe, expect, it } from "vitest";
import type { LocalFile } from "./local-file.ts";
import { repeatedProgramStream } from "./testing/repeated-program-stream.ts";
import { untilShown } from "./testing/shown-colour.ts";
import { editedOldVideo } from "./testing/video-files.ts";
import { never, startConvertingEngine } from "./testing/video-harness.ts";
import { barLines, combOf } from "./testing/white-bar.ts";

const CLIP = "interlaced-ac3-51.vob";

/** The clip has as many pictures, each of which is shown for as many ms. */
const PICTURES = 50;
const PICTURE_MS = 40;

/** How often the clip comes in a file that is longer than what is converted ahead. */
const REPEATED = 30;

/**
 * What the bar moves from field to field in shown pixels: 16 of 720 columns, which are
 * shown as 1024. A picture that is not deinterlaced has a comb of this width.
 */
const FIELD_STEP = (16 / 720) * 1024;

/** The bar starts again at the left after as many fields, two of which make a picture. */
const FIELDS_ACROSS = 40;

/** Shown pixels by which an edge may be off: the encoder blurs it. */
const EDGE_TOLERANCE = 2;

/** An engine that has opened `file` and is shown, with its `<video>` element. */
async function open(file: LocalFile) {
  const { engine, container } = startConvertingEngine();
  engine.showIn(container);
  await engine.open(file, never());
  return { engine, video: container.querySelector("video")! };
}

/** Expects picture `number` of the clip in `video`, and that it has no stripes. */
function expectSmooth(video: HTMLVideoElement, number: number): void {
  // The clip begins with the second field of its recipe, and the first field of a picture
  // is the one that stays.
  const field = (number % PICTURES) * 2 + 1;
  const left = (field % FIELDS_ACROSS) * FIELD_STEP;
  const shown = barLines(video)[0]!.left;
  expect(Math.abs(shown - left), `place of ${number}`).toBeLessThan(
    EDGE_TOLERANCE,
  );
  expect(combOf(video), `comb of ${number}`).toBeLessThan(EDGE_TOLERANCE);
}

describe("an interlaced picture in ConvertingEngine", () => {
  // Every picture is looked at, so that those are among them where the filter Workers
  // take turns.
  it("has no stripes at the start and after a seek", async () => {
    const file = await repeatedProgramStream(CLIP, {
      times: REPEATED,
      every: (PICTURES * PICTURE_MS) / 1000,
    });
    const { engine, video } = await open(file);
    /** Looks at the picture `number`. */
    const lookAt = async (number: number) => {
      const ms = (number + 0.5) * PICTURE_MS;
      await untilShown(video, () => engine.seekTo(ms));
      expectSmooth(video, number);
    };
    /** Looks at 12 pictures from `first` on. */
    const lookFrom = async (first: number) => {
      for (let number = first; number < first + 12; number += 1) {
        await lookAt(number);
      }
    };

    await lookFrom(1);
    await lookAt(0);
    // So far ahead that the conversion starts anew there.
    const far = (REPEATED - 1) * PICTURES + 9;
    await lookFrom(far);
    expect(video.buffered.start(0)).toBeCloseTo((far * PICTURE_MS) / 1000, 1);
  });

  it("stays as it is where the file says that it is not interlaced", async () => {
    const file = await editedOldVideo(CLIP, (bytes) => {
      let count = 0;
      for (let at = 0; at < bytes.length - 8; at += 1) {
        // The start code of an extension, and the number of the one for a picture.
        const isExtension =
          bytes[at] === 0 &&
          bytes[at + 1] === 0 &&
          bytes[at + 2] === 1 &&
          bytes[at + 3] === 0xb5 &&
          bytes[at + 4]! >> 4 === 8;
        if (!isExtension) continue;
        // "progressive_frame" (ISO/IEC 13818-2, 6.2.3.1).
        bytes[at + 8] = bytes[at + 8]! | 0x80;
        count += 1;
      }
      expect(count).toBe(PICTURES);
    });
    const { engine, video } = await open(file);

    await untilShown(video, () => engine.seekTo(500));

    // So the lines of both fields are still there.
    const comb = combOf(video);
    expect(Math.abs(comb - FIELD_STEP)).toBeLessThan(EDGE_TOLERANCE);
  });
});
