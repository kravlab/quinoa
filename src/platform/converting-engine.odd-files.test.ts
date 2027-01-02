// Files with flaws that old ones have, in the engine that converts: timestamps that start
// again in the middle, no index, and a picture whose shape changes on the way.
import { describe, expect, it } from "vitest";
import { read } from "../core/observable.ts";
import { LocalFile } from "./local-file.ts";
import { heardHertz } from "./testing/heard-tone.ts";
import { repeatedTransportStream } from "./testing/repeated-clip.ts";
import { colourAfter, untilShown } from "./testing/shown-colour.ts";
import { shownNumber } from "./testing/test-picture.ts";
import { editedOldVideo, oldVideoFixture } from "./testing/video-files.ts";
import {
  never,
  reach,
  startConvertingEngine,
} from "./testing/video-harness.ts";

/** An engine that has opened `file` and is shown, with its `<video>` element. */
async function open(file: LocalFile) {
  const { engine, container } = startConvertingEngine();
  engine.showIn(container);
  await engine.open(file, never());
  return { engine, video: container.querySelector("video")! };
}

/** The clip three times in one file, with the timestamps of the first in each. */
async function threeTimes(name: string): Promise<LocalFile> {
  if (name.endsWith(".ts")) {
    return repeatedTransportStream(name, { times: 3, every: 0 });
  }
  const { file } = await oldVideoFixture(name);
  return new LocalFile(new File([file, file, file], name));
}

/** Pictures by which the clips may be apart: their sound and picture end differently. */
const PICTURES_APART = 3;

describe("a file whose timestamps start again", () => {
  it.each(["h264-aac.ts", "mpeg2-dts.ts", "mpeg2-lpcm.vob"])(
    "plays on through all of %s",
    async (name) => {
      const { engine, video } = await open(await threeTimes(name));

      // The third time that the clip comes, after about 4 s.
      engine.seekTo(1700);
      await engine.play();
      await reach(engine, ({ timeMs }) => timeMs > 4500);
      const hertz = await heardHertz(video);
      engine.pause();

      expect(hertz).toBeGreaterThan(420);
      expect(hertz).toBeLessThan(460);
      const { durationMs, error } = read(engine.playback);
      expect(error).toBeNull();
      expect(durationMs).toBeGreaterThan(5900);
      expect(durationMs).toBeLessThan(6300);
      for (const [ms, number] of [
        [3000, 25],
        [700, 17],
        [5000, 25],
      ] as const) {
        await untilShown(video, () => engine.seekTo(ms));
        const apart = (await shownNumber(video)) - number;
        expect(Math.abs(apart)).toBeLessThanOrEqual(PICTURES_APART);
      }
    },
  );
});

/** Where `text` begins in `bytes`, from `from` on; -1 when it does not come. */
const find = (bytes: Uint8Array, text: string, from = 0) =>
  new TextDecoder("latin1").decode(bytes).indexOf(text, from);

describe("a file without an index", () => {
  it("shows the asked picture forward and backward", async () => {
    const file = await editedOldVideo("clock-xvid-mp3.avi", (bytes) => {
      // Readers pass over a part of this name.
      bytes.set(new TextEncoder().encode("JUNK"), find(bytes, "idx1"));
    });
    const { engine, video } = await open(file);

    const shown: string[] = [];
    for (const ms of [5960, 2500, 7900, 980]) {
      shown.push(await colourAfter(video, () => engine.seekTo(ms)));
    }

    expect(shown).toEqual(["cyan", "blue", "black", "red"]);
    expect(read(engine.playback).durationMs).toBeGreaterThan(7900);
  });
});

/** What begins a sequence header of MPEG-1 and MPEG-2. */
const SEQUENCE_HEADER = "\0\0\x01\xb3";

describe("a picture whose shape changes only in its header", () => {
  it("keeps the shape that it has started with", async () => {
    const file = await editedOldVideo("mpeg2-lpcm.vob", (bytes) => {
      const first = find(bytes, SEQUENCE_HEADER);
      let at = find(bytes, SEQUENCE_HEADER, first + 1);
      expect(at).toBeGreaterThan(0);
      for (; at >= 0; at = find(bytes, SEQUENCE_HEADER, at + 1)) {
        // The number of the shape: 2 is 4:3.
        bytes[at + 7] = (bytes[at + 7]! & 15) | 0x20;
      }
    });
    const { engine, video } = await open(file);

    const shown: number[] = [];
    for (const ms of [1900, 500, 1505]) {
      await untilShown(video, () => engine.seekTo(ms));
      shown.push(await shownNumber(video));
    }

    expect(shown).toEqual([47, 12, 37]);
    expect(read(engine.playback).error).toBeNull();
  });
});
