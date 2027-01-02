import { describe, expect, test } from "vitest";

import {
  framesIn,
  headerOf,
  silentFrame,
} from "./worker/conversion/mp3-frames.ts";

/** A frame of MPEG-1, 48 kHz, mono and 32 kbit/s, which has 96 bytes, full of `value`. */
function smallFrame(value: number): Uint8Array<ArrayBuffer> {
  const frame = new Uint8Array(96).fill(value);
  frame.set([0xff, 0xfb, 0x14, 0xc0]);
  return frame;
}

/** The bytes of `parts` in one piece. */
const inOne = (...parts: readonly (readonly number[] | Uint8Array)[]) =>
  Uint8Array.from(parts.flatMap((part) => [...part]));

describe("the header of an MP3 frame", () => {
  // The lengths are those of the tables of the standard, worked out by hand.
  test.each([
    ["MPEG-1, 128 kbit/s", [0xff, 0xfb, 0x90, 0x00], 417, 1152, 44_100],
    ["MPEG-1, one byte longer", [0xff, 0xfb, 0x92, 0x00], 418, 1152, 44_100],
    ["MPEG-1, 32 kbit/s, mono", [0xff, 0xfb, 0x14, 0xc0], 96, 1152, 48_000],
    ["MPEG-1 with a checksum", [0xff, 0xfa, 0xe8, 0x00], 1440, 1152, 32_000],
    ["MPEG-2, 64 kbit/s", [0xff, 0xf3, 0x84, 0x00], 192, 576, 24_000],
    ["MPEG-2.5, 8 kbit/s", [0xff, 0xe3, 0x18, 0xc0], 72, 576, 8000],
  ])("tells the length of a frame of %s", (_, bytes, length, samples, rate) => {
    const header = headerOf(new Uint8Array(bytes), 0);

    expect(header?.bytes).toBe(length);
    expect(header?.seconds).toBeCloseTo(samples / rate, 9);
  });

  test.each([
    ["no mark", [0xfe, 0xfb, 0x90, 0x00]],
    ["Layer II", [0xff, 0xfd, 0x90, 0x00]],
    ["a version that is none", [0xff, 0xeb, 0x90, 0x00]],
    ["a bit rate that is not told", [0xff, 0xfb, 0x00, 0x00]],
    ["a bit rate that is none", [0xff, 0xfb, 0xf0, 0x00]],
    ["a sample rate that is none", [0xff, 0xfb, 0x9c, 0x00]],
    ["its end missing", [0xff, 0xfb, 0x90]],
  ])("is not found in bytes with %s", (_, bytes) => {
    expect(headerOf(new Uint8Array(bytes), 0)).toBeNull();
  });
});

describe("the frames in a packet", () => {
  const [one, two] = [smallFrame(1), smallFrame(2)];
  // The third begins like a frame that is longer than what follows.
  const junk = [7, 0xff, 0xfb, 0x14, 0xc0, 9, 9];

  test.each([
    ["one frame", one, [one], false, false],
    ["several frames", inOne(one, two), [one, two], false, false],
    ["junk before the frame", inOne(junk, one), [one], true, false],
    ["a cut-off frame", one.slice(0, 95), [], false, true],
    ["a cut-off one behind a whole", inOne(one, [255, 251, 20, 192]), [one]],
    ["a whole one and a few zeros", inOne(one, [0, 0]), [one], false, false],
    ["no frame", inOne([1, 2, 3, 4, 5, 6]), [], false, true],
  ])(
    "are found in %s",
    (_, packet, frames, lostBefore = false, lostBehind = true) => {
      expect(framesIn(packet)).toEqual({ frames, lostBefore, lostBehind });
    },
  );
});

describe("a silent frame", () => {
  test.each([
    ["44.1 kHz", [0xff, 0xfb, 0x93, 0x64], [0xff, 0xfb, 0x10, 0x64], 104],
    ["a checksum", [0xff, 0xfa, 0xe8, 0x00], [0xff, 0xfb, 0x18, 0x00], 144],
    ["MPEG-2", [0xff, 0xf3, 0x84, 0x00], [0xff, 0xf3, 0x14, 0x00], 24],
  ])("fits to a sound of %s", (_, header, own, length) => {
    const silence = silentFrame(new Uint8Array(header));

    expect([...silence.subarray(0, 4)]).toEqual(own);
    expect(silence).toHaveLength(length);
    expect(silence.subarray(4).every((byte) => byte === 0)).toBe(true);
  });
});
