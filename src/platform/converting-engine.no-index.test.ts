// An AVI without its index in the engine that converts, which nothing tells where its
// keyframes are.
import { expect, it } from "vitest";
import { LocalFile } from "./local-file.ts";
import { untilShown } from "./testing/shown-colour.ts";
import { shownPixels } from "./testing/test-picture.ts";
import { oldVideoFixture } from "./testing/video-files.ts";
import { openConverted } from "./testing/video-harness.ts";

/** The clip: two seconds of 25 pictures each, with a keyframe each. */
const CLIP = "msmpeg4v3-adpcm-ima.avi";
const RATE = 25;
const PICTURES = 50;

/** Copies of the clip before the gap: more than what is converted ahead. */
const COPIES = 30;

/** The pictures of the last copy before the gap, and the ones left out there. */
const BEFORE_GAP = 12;
const LEFT_OUT = 50;

/**
 * The clip several times without an index, and with a gap of two seconds in the last
 * copy, longer than from one keyframe to the next: a recorder that is too slow writes
 * empty pictures.
 */
async function withGap(): Promise<LocalFile> {
  const { file } = await oldVideoFixture(CLIP);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = new TextDecoder("latin1").decode(bytes);
  const start = text.indexOf("movi") + 4;
  const end = text.indexOf("idx1", start);
  let gap = start;
  for (let picture = 0; picture <= BEFORE_GAP; picture += 1) {
    gap = text.indexOf("00dc", gap + 1);
  }
  const empty = new Uint8Array(8);
  empty.set(new TextEncoder().encode("00dc"));
  const added = COPIES * (end - start) + LEFT_OUT * empty.length;
  const view = new DataView(bytes.buffer);
  for (const length of [4, start - 8]) {
    view.setUint32(length, view.getUint32(length, true) + added, true);
  }
  // The length of each stream, in units of its own.
  for (let at = 0; (at = text.indexOf("strh", at + 1)) > 0;) {
    const length = view.getUint32(at + 40, true);
    view.setUint32(at + 40, length * (COPIES + 1) + LEFT_OUT, true);
  }
  const copy = bytes.subarray(start, end);
  const parts = [
    bytes.subarray(0, start),
    ...Array<Uint8Array<ArrayBuffer>>(COPIES).fill(copy),
    bytes.subarray(start, gap),
    ...Array<Uint8Array<ArrayBuffer>>(LEFT_OUT).fill(empty),
    bytes.subarray(gap, end),
  ];
  return new LocalFile(new File(parts, file.name, { type: file.type }));
}

/** What is shown of `file` in the middle of the time of its picture `number`. */
async function pictureOf(file: LocalFile, number: number) {
  const { engine, video } = await openConverted(file);
  const ms = ((number + 0.5) / RATE) * 1000;
  await untilShown(video, () => engine.seekTo(ms));
  return shownPixels(video);
}

/** How much two pictures differ: 0 when not at all, 255 from black to white. */
const difference = (one: Uint8ClampedArray, other: Uint8ClampedArray) =>
  one.reduce((sum, part, at) => sum + Math.abs(part - other[at]!), 0) /
  one.length;

it("shows a picture far behind the last keyframe as it is", async () => {
  const expected = await pictureOf(await oldVideoFixture(CLIP), 20);

  const number = COPIES * PICTURES + LEFT_OUT + 20;
  const shown = await pictureOf(await withGap(), number);

  expect(difference(shown, expected)).toBeLessThan(5);
});
