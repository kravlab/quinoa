// Damaged, cut off and hostile headers of MP4 files: they give null, or the list
// when all of it is there, and never an exception or an endless loop.
import { describe, expect, it } from "vitest";
import { bytesOf } from "../../testing/bytes.ts";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  box,
  esds,
  FTYP,
  latin,
  longBoxStart,
  mdhd,
  mp4WithTracks,
  soundEntry,
  trak,
  zeros,
} from "../../testing/mp4-file.ts";
import { readAudioHeader } from "../audio-header.ts";

/** How many Audio tracks the file has; null when its header is not understood. */
const countIn = async (bytes: Uint8Array) =>
  (await readAudioHeader(new FakePickedFile("film.mp4", bytes)))?.tracks
    .length ?? null;

/** What a box of any size starts with. */
const boxStart = (size: number, type: string) =>
  Uint8Array.from([0, 0, 0, size, ...latin(type)]);

describe("the header of a damaged MP4", () => {
  it("gives the list only when the file is cut off behind it", async () => {
    const mdat = box("mdat", zeros(9));
    const file = bytesOf(FTYP, box("moov", trak(), trak()), mdat);
    const needed = file.length - mdat.length;

    const counts = await Promise.all(
      Array.from(file, (_, length) => countIn(file.subarray(0, length))),
    );

    expect(counts).toEqual(
      counts.map((_, length) => (length < needed ? null : 2)),
    );
  });

  it("is not understood when the file is cut off in front of the moov box", async () => {
    expect(await countIn(bytesOf(FTYP, boxStart(99, "mdat")))).toBeNull();
    expect(await countIn(bytesOf(FTYP, box("mdat", zeros(9))))).toBeNull();
    expect(await countIn(FTYP)).toBeNull();
  });

  it("never makes the reading fail, whichever byte is wrong", async () => {
    const file = mp4WithTracks(
      trak({
        entries: [soundEntry("mp4a", 2, esds(0x40, [0x11, 0x88]))],
        more: [box("udta", box("name", latin("Dub")))],
      }),
      trak({ media: [mdhd(0), box("elng", zeros(4), latin("ru\0"))] }),
    );
    /** Whether the reading ends well with `byte` at the place `at`. */
    const endsWell = async (at: number, byte: number) => {
      const header = await readAudioHeader(
        new FakePickedFile("film.mp4", file.with(at, byte)),
      );
      return header === null || header.replacementsFor(2).length <= 2;
    };

    for (const at of file.keys()) {
      for (const byte of [0x00, 0x01, 0x07, 0x08, 0x7f, 0x80, 0xff]) {
        expect(await endsWell(at, byte), `${byte} at ${at}`).toBe(true);
      }
    }
  });

  it("is not understood with too many boxes in the whole file", async () => {
    const empty = box("free");
    /** An Audio track with `count` boxes more than usual. */
    const padded = (count: number) =>
      trak({ more: new Array<Uint8Array>(count).fill(empty) });
    const fileWith = (count: number) =>
      mp4WithTracks(...new Array<Uint8Array>(5).fill(padded(count)));

    expect(await countIn(fileWith(1900))).toBe(5);
    expect(await countIn(fileWith(2100))).toBeNull();
  });

  it.each([
    ["a box smaller than its own start", [boxStart(4, "free"), trak()]],
    [
      "a box smaller than its own start with a long size",
      [longBoxStart("free", -4), trak()],
    ],
    ["no boxes in a track", [box("trak")]],
    ["no language in a track", [trak({ media: [] })]],
    ["no sample description in a track", [trak({ entries: [] })]],
    [
      "a sample description without all fields",
      [trak({ entries: [box("ac-3", zeros(27))] }), trak()],
    ],
    ["a box that goes on behind its parent", [trak(), boxStart(9, "free")]],
  ])("is not understood with %s", async (_what, boxes) => {
    expect(await countIn(mp4WithTracks(...boxes))).toBeNull();
  });
});
