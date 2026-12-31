// The changed copy of the header of an MP4 that lets Chromium play another Audio
// track: it plays the first enabled one that it can decode (ADR 0004).
import { describe, expect, it } from "vitest";
import { changed } from "../../testing/changed-copy.ts";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import { mp4WithTracks, soundEntry, trak } from "../../testing/mp4-file.ts";
import { readAudioHeader } from "../audio-header.ts";

/** The header of an MP4 with these bytes. */
const headerOf = async (bytes: Uint8Array) =>
  (await readAudioHeader(new FakePickedFile("film.mp4", bytes)))!;

const ENABLED = trak({ flags: 3 });
const DISABLED = trak({ flags: 2 });

describe("the replacements for an Audio track of an MP4", () => {
  it("enable it alone and leave the other flags and tracks as they are", async () => {
    const video = trak({ handler: "vide", flags: 7 });
    const subtitles = trak({ handler: "sbtl", flags: 1 });
    /** The file with these flags of its three Audio tracks. */
    const fileWith = (one: number, two: number, three: number) =>
      mp4WithTracks(
        ...[video, trak({ flags: one }), subtitles],
        ...[trak({ flags: two }), trak({ flags: three })],
      );
    const file = fileWith(0x0f, 0x06, 0x01);

    const { replacementsFor } = await headerOf(file);

    expect(changed(file, replacementsFor(2))).toEqual(
      fileWith(0x0e, 0x07, 0x00),
    );
  });

  it("are only the bytes that change, in the order of the file", async () => {
    const file = mp4WithTracks(ENABLED, DISABLED, ENABLED, DISABLED);
    const { replacementsFor } = await headerOf(file);
    /** Where the last byte of the flags of the `index`th track is. */
    const flagsAt = (index: number) =>
      file.length - (4 - index) * ENABLED.length + 19;

    expect(replacementsFor(4)).toEqual([
      { offset: flagsAt(0), bytes: Uint8Array.of(2) },
      { offset: flagsAt(2), bytes: Uint8Array.of(2) },
      { offset: flagsAt(3), bytes: Uint8Array.of(3) },
    ]);
  });

  it.each([
    ["enabled alone already", 2],
    ["not in the file", 0],
    ["not in the file", 3],
  ])("are none for a track that is %s (%i)", async (_what, number) => {
    const { replacementsFor } = await headerOf(
      mp4WithTracks(DISABLED, ENABLED),
    );

    expect(replacementsFor(number)).toEqual([]);
  });
});

describe("the Audio track heard from an untouched MP4", () => {
  it("is the first enabled one of those that can be played", async () => {
    const file = mp4WithTracks(DISABLED, ENABLED, ENABLED);
    const { heardFirst } = await headerOf(file);

    expect(heardFirst(new Set([3, 2, 1]))).toBe(2);
    expect(heardFirst(new Set([1, 3]))).toBe(3);
  });

  // Chromium plays silence then, also when a disabled one could be played.
  it("is none when none of those that can be played is enabled", async () => {
    const file = mp4WithTracks(DISABLED, ENABLED, DISABLED, DISABLED);
    const { heardFirst } = await headerOf(file);

    expect(heardFirst(new Set([4, 3]))).toBeNull();
    expect(heardFirst(new Set())).toBeNull();
  });

  describe("with a codec that no type names", () => {
    const unknown = (flags: number) =>
      trak({ flags, entries: [soundEntry("Qclp", 2)] });

    // The browser is never asked about that codec, so it may be the one heard.
    it("is not known when an enabled one stands before the first playable one", async () => {
      const file = mp4WithTracks(unknown(3), ENABLED);
      const { heardFirst } = await headerOf(file);

      expect(heardFirst(new Set([2]))).toBeNull();
    });

    it.each([
      ["a disabled one stands before it", [unknown(2), ENABLED], 2],
      ["an enabled one stands behind it", [ENABLED, unknown(3)], 1],
    ])("is the first playable one when %s", async (_what, traks, heard) => {
      const { heardFirst } = await headerOf(mp4WithTracks(...traks));

      expect(heardFirst(new Set([heard]))).toBe(heard);
    });
  });
});
