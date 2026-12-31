// Damaged, cut off and hostile headers of MKV files: they give null, or the list
// when all of it is there, and never an exception or an endless loop.
import { describe, expect, it } from "vitest";
import { bigEndian, bytesOf } from "../../testing/bytes.ts";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  audioEntry,
  EBML_HEADER,
  element,
  MKV,
  mkvBytes,
  mkvWithTracks,
  sizeBytes,
  text,
  uint,
  UNKNOWN_SIZE,
} from "../../testing/mkv-file.ts";
import { SparseFile } from "../../testing/sparse-file.ts";
import { readAudioHeader } from "../audio-header.ts";

const TRACKS = element(MKV.tracks, audioEntry(), audioEntry());

/** How many Audio tracks the file has; null when its header is not understood. */
const countIn = async (bytes: Uint8Array) =>
  (await readAudioHeader(new FakePickedFile("film.mkv", bytes)))?.tracks
    .length ?? null;

describe("the header of a damaged MKV", () => {
  it("is not understood when the file ends before the Tracks element", async () => {
    const info = element(MKV.info, [1, 2, 3]);

    expect(await countIn(mkvBytes(info))).toBeNull();
    expect(await countIn(EBML_HEADER)).toBeNull();
  });

  it("gives the list only when the file is cut off behind it", async () => {
    const file = mkvBytes(
      element(MKV.info, [1, 2, 3]),
      TRACKS,
      element(MKV.cluster, new Uint8Array(9)),
    );
    const needed = file.length - 9 - 5;

    const counts = await Promise.all(
      Array.from(file, (_, length) => countIn(file.subarray(0, length))),
    );

    expect(counts).toEqual(
      counts.map((_, length) => (length < needed ? null : 2)),
    );
  });

  it("is understood when only the size of the Segment is too long", async () => {
    const file = bytesOf(
      EBML_HEADER,
      bigEndian(MKV.segment),
      sizeBytes(2 ** 40),
      TRACKS,
    );

    expect(await countIn(file)).toBe(2);
  });

  it.each([
    ["Tracks that go on behind the file", [bigEndian(MKV.tracks), [0x90]]],
    [
      "Tracks of a size that is not told",
      [bigEndian(MKV.tracks), UNKNOWN_SIZE],
    ],
    [
      "an entry that goes on behind the Tracks",
      [bigEndian(MKV.tracks), [0x82], [MKV.entry, 0x85], TRACKS],
    ],
    [
      "an entry of a size that is not told",
      // Read as a number, the size would be 127, which is what follows.
      [
        element(
          MKV.tracks,
          [MKV.entry, 0xff],
          uint(MKV.type, 1),
          element(MKV.void, new Uint8Array(122)),
        ),
      ],
    ],
    [
      "an element that goes on behind its entry",
      [element(MKV.tracks, [MKV.entry, 0x82, MKV.type, 0x81], audioEntry())],
    ],
    ["an id without a length", [element(MKV.tracks, [0x00, 0x81, 0x00])]],
    ["a size without a length", [element(MKV.tracks, [MKV.void, 0x00])]],
    ["an id that is cut off", [element(MKV.tracks, [0x40])]],
    [
      "a number of more than 8 bytes",
      [
        element(
          MKV.tracks,
          element(MKV.entry, element(MKV.type, bigEndian(2, 9))),
        ),
      ],
    ],
    ["an entry without a type", [element(MKV.tracks, element(MKV.entry))]],
    [
      "an entry without a codec",
      [element(MKV.tracks, element(MKV.entry, uint(MKV.type, 2)))],
    ],
    [
      "an entry with an empty codec",
      [
        element(
          MKV.tracks,
          element(MKV.entry, uint(MKV.type, 2), text(MKV.codec, "")),
        ),
      ],
    ],
  ])("is not understood with %s", async (_what, segment) => {
    const file = mkvBytes(bytesOf(...segment));

    expect(await countIn(file)).toBeNull();
  });

  it("has no Audio tracks when its Tracks element is empty", async () => {
    expect(await countIn(mkvWithTracks())).toBe(0);
  });

  it.each([
    ["Tracks of 1 TiB", MKV.tracks, sizeBytes(2 ** 40)],
    ["Tracks of a size that is not told", MKV.tracks, UNKNOWN_SIZE],
    ["a SeekHead of 1 TiB", MKV.seekHead, sizeBytes(2 ** 40)],
  ])("reads little of a file with %s", async (_what, id, size) => {
    const start = bytesOf(EBML_HEADER, bigEndian(MKV.segment), UNKNOWN_SIZE);
    const large = bytesOf(start, bigEndian(id), size);
    const file = new SparseFile(
      "film.mkv",
      2 ** 41,
      new Map([
        [0, large],
        [large.length + 2 ** 40, element(MKV.cluster)],
      ]),
    );

    expect(await readAudioHeader(file)).toBeNull();
    expect(file.ranges.every(([from, to]) => to - from <= 12)).toBe(true);
  });

  it.each([
    ["the Segment", (all: Uint8Array) => mkvBytes(all, TRACKS)],
    ["the Tracks", (all: Uint8Array) => mkvWithTracks(all, audioEntry())],
  ])("is not understood with too many elements in %s", async (_in, fileOf) => {
    const empty = element(MKV.void);
    const many = (count: number) =>
      bytesOf(...new Array<Uint8Array>(count).fill(empty));

    expect(await countIn(fileOf(many(900)))).not.toBeNull();
    expect(await countIn(fileOf(many(1100)))).toBeNull();
  });

  it("never makes the reading fail, whichever byte is wrong", async () => {
    const file = mkvBytes(
      element(
        MKV.seekHead,
        element(
          MKV.seek,
          element(MKV.seekId, bigEndian(MKV.tracks)),
          uint(MKV.seekPosition, 1),
        ),
      ),
      element(
        MKV.tracks,
        element(MKV.crc32, [1, 2, 3, 4]),
        audioEntry(text(MKV.name, "Dub"), text(MKV.language, "rus")),
        audioEntry(element(MKV.codecPrivate, [0x11, 0x88])),
      ),
    );
    /** Whether the reading ends well with `byte` at the place `at`. */
    const endsWell = async (at: number, byte: number) => {
      const header = await readAudioHeader(
        new FakePickedFile("film.mkv", file.with(at, byte)),
      );
      return header === null || header.replacementsFor(2).length <= 2;
    };

    for (const at of file.keys()) {
      for (const byte of [0x00, 0x01, 0x40, 0x7f, 0x80, 0xec, 0xff]) {
        expect(await endsWell(at, byte), `${byte} at ${at}`).toBe(true);
      }
    }
  });
});
