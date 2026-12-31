// The changed copy of the header of an MKV that lets Chromium play another Audio
// track: it plays the first one that it can decode (ADR 0004).
import { describe, expect, it } from "vitest";
import { bytesOf } from "../../testing/bytes.ts";
import { changed } from "../../testing/changed-copy.ts";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  audioEntry,
  element,
  mkvWithTracks,
  MKV,
  text,
  uint,
} from "../../testing/mkv-file.ts";
import { readAudioHeader } from "../audio-header.ts";

const VIDEO = element(MKV.entry, uint(MKV.type, 1), text(MKV.codec, "V_VP9"));
const SUBTITLES = element(MKV.entry, uint(MKV.type, 17));
const ONE = audioEntry(text(MKV.name, "The first"));
const TWO = audioEntry(text(MKV.name, "Second"));
const THREE = audioEntry(text(MKV.name, "3"));

/** The header of an MKV with these bytes. */
const headerOf = async (bytes: Uint8Array) =>
  (await readAudioHeader(new FakePickedFile("film.mkv", bytes)))!;

describe("the replacements for an Audio track of an MKV", () => {
  it("move its entry in front of the other Audio tracks", async () => {
    const file = mkvWithTracks(VIDEO, ONE, SUBTITLES, TWO, VIDEO, THREE);

    const { replacementsFor } = await headerOf(file);

    expect(changed(file, replacementsFor(3))).toEqual(
      mkvWithTracks(VIDEO, THREE, ONE, SUBTITLES, TWO, VIDEO),
    );
  });

  it("change nothing but what is from the first Audio track to the chosen one", async () => {
    const file = mkvWithTracks(VIDEO, ONE, SUBTITLES, TWO, THREE);

    const { replacementsFor } = await headerOf(file);

    expect(replacementsFor(2)).toEqual([
      {
        offset: file.length - bytesOf(ONE, SUBTITLES, TWO, THREE).length,
        bytes: bytesOf(TWO, ONE, SUBTITLES),
      },
    ]);
  });

  it.each([
    ["the first", 1],
    ["none in the file", 0],
    ["none in the file", 3],
  ])("are none for a track that is %s (%i)", async (_what, number) => {
    const { replacementsFor } = await headerOf(mkvWithTracks(VIDEO, ONE, TWO));

    expect(replacementsFor(number)).toEqual([]);
  });

  it("bring the checksum of the Tracks element up to date", async () => {
    // Both checksums are those of Python's zlib.crc32 over the entries.
    const file = mkvWithTracks(
      element(MKV.crc32, [0x54, 0x6c, 0xcf, 0xe6]),
      ONE,
      TWO,
    );

    const { replacementsFor } = await headerOf(file);

    expect(changed(file, replacementsFor(2))).toEqual(
      mkvWithTracks(element(MKV.crc32, [0x25, 0x88, 0xe8, 0x65]), TWO, ONE),
    );
  });

  it("leave alone what is no checksum by its size", async () => {
    const odd = element(MKV.crc32, [1, 2]);
    const file = mkvWithTracks(odd, ONE, TWO);

    const { replacementsFor } = await headerOf(file);

    expect(changed(file, replacementsFor(2))).toEqual(
      mkvWithTracks(odd, TWO, ONE),
    );
  });
});

describe("the Audio track heard from an untouched MKV", () => {
  it.each([
    [[1, 2, 3], 1],
    [[3, 2], 2],
    [[], null],
  ])("is the first of the playable ones %j: %j", async (playable, heard) => {
    const { heardFirst } = await headerOf(mkvWithTracks(ONE, TWO, THREE));

    expect(heardFirst(new Set(playable))).toBe(heard);
  });
});

describe("the Audio track heard from an untouched MKV with an unknown codec", () => {
  const UNKNOWN = element(
    MKV.entry,
    uint(MKV.type, 2),
    text(MKV.codec, "A_TTA1"),
  );

  // The browser is never asked about that codec, so it may be the one heard.
  it("is not known when it stands before the first playable one", async () => {
    const { heardFirst } = await headerOf(mkvWithTracks(ONE, UNKNOWN, THREE));

    expect(heardFirst(new Set([3]))).toBeNull();
  });

  it("is the first playable one when it stands behind that", async () => {
    const { heardFirst } = await headerOf(mkvWithTracks(ONE, UNKNOWN, THREE));

    expect(heardFirst(new Set([1, 3]))).toBe(1);
  });
});
