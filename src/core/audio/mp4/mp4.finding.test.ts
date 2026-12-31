// How the `moov` box of an MP4 or QuickTime file is found: in front of the sound
// and the picture, or behind them.
import { describe, expect, it } from "vitest";
import { bytesOf } from "../../testing/bytes.ts";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  box,
  FTYP,
  latin,
  longBoxStart,
  trak,
  zeros,
} from "../../testing/mp4-file.ts";
import { SparseFile } from "../../testing/sparse-file.ts";
import { readAudioHeader } from "../audio-header.ts";

/** How many Audio tracks the file has; null when its header is not understood. */
const countIn = async (bytes: Uint8Array) =>
  (await readAudioHeader(new FakePickedFile("film.mp4", bytes)))?.tracks
    .length ?? null;

describe("the moov box", () => {
  it.each(["mdat", "wide", "free", "skip"])(
    "is found in an old QuickTime file that starts with %s",
    async (type) => {
      const file = bytesOf(box(type, zeros(9)), box("moov", trak()));

      expect(await countIn(file)).toBe(1);
      expect(await countIn(box("moov", trak()))).toBe(1);
    },
  );

  it("goes on to the end of the file when it has the size 0", async () => {
    const file = bytesOf(FTYP, zeros(4), latin("moov"), trak(), trak());

    expect(await countIn(file)).toBe(2);
  });

  it("is found beyond 4 GiB without a look at the sound and the picture", async () => {
    const start = bytesOf(FTYP, longBoxStart("mdat", 5 * 2 ** 30));
    const moovAt = start.length + 5 * 2 ** 30;
    const moov = box("moov", trak(), trak());
    const file = new SparseFile(
      "film.mp4",
      moovAt + moov.length,
      new Map([
        [0, start],
        [moovAt, moov],
      ]),
    );

    const header = await readAudioHeader(file);

    expect(header?.tracks).toHaveLength(2);
    expect(
      file.ranges.filter(([from, to]) => to > start.length && from < moovAt),
    ).toEqual([]);
    expect(
      Math.max(...file.ranges.map(([from, to]) => to - from)),
    ).toBeLessThan(100);
  });
});
