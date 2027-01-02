// What the browser has to decode for Conversion to show a picture (ADR 0005, D27),
// told of files that name other codecs than the fixtures do: the codec that the
// header names, and null where it does not matter or is not known.
import { describe, expect, it } from "vitest";
import { convertiblePictures } from "./convertible-picture.ts";
import { bigEndian, bytesOf } from "./testing/bytes.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";
import {
  audioEntry,
  element,
  MKV,
  mkvWithTracks,
  text,
  uint,
} from "./testing/mkv-file.ts";
import { box, latin, mp4WithTracks, trak, zeros } from "./testing/mp4-file.ts";

/** What is told of these bytes, under a name that says nothing. */
const told = (bytes: Uint8Array) =>
  convertiblePictures(new FakePickedFile("film", bytes));

/** The types that the browser is asked for. */
const H264 = 'video/mp4; codecs="avc1.42E01E"';
const HEVC = 'video/mp4; codecs="hev1.1.6.L93.B0"';
const VP8 = 'video/webm; codecs="vp8"';
const VP9 = 'video/webm; codecs="vp09.00.10.08"';
const AV1 = 'video/mp4; codecs="av01.0.04M.08"';
const VC1 = 'video/mp4; codecs="vc-1"';

/** An FLV file whose one tag, of a picture, has this data. */
const flvOf = (data: Uint8Array) =>
  bytesOf(
    latin("FLV\x01"),
    // The flags, the size of the header and that of the tag before the first one.
    [5, 0, 0, 0, 9, 0, 0, 0, 0],
    // The type of the tag, its size, its time and its stream.
    [9],
    bigEndian(data.length, 3),
    zeros(7),
    data,
    bigEndian(data.length + 11, 4),
  );

describe("the picture of an FLV file", () => {
  // The low half of the first byte is the id of the codec, the high one of a keyframe.
  it.each([
    [3, 'video/mp4; codecs="fsv1"'],
    [4, 'video/mp4; codecs="vp6f"'],
    [5, 'video/mp4; codecs="vp6f"'],
    [6, 'video/mp4; codecs="fsv1"'],
    // Sorenson H.263, which the decoder has.
    [2, null],
    [9, null],
  ])("is told by the codec id %i of its tag", async (id, asked) => {
    const bytes = flvOf(bytesOf([0x10 + id], zeros(20)));

    expect(await told(bytes)).toEqual([asked]);
  });

  it("is a common profile of H.264 without its settings", async () => {
    // The packet type 1: a picture, not the settings of the codec.
    const bytes = flvOf(bytesOf([0x17, 1], zeros(20)));

    expect(await told(bytes)).toEqual([H264]);
  });

  // The newer form of the tag, which has a FourCC behind the first byte.
  it.each([
    ["avc1", H264],
    ["hvc1", HEVC],
    ["vp08", VP8],
    ["vp09", VP9],
    ["av01", AV1],
    ["vvc1", null],
  ])("is told by the FourCC %s of its tag", async (code, asked) => {
    const bytes = flvOf(bytesOf([0x91], latin(code), zeros(20)));

    expect(await told(bytes)).toEqual([asked]);
  });

  it("is HEVC of the profile that its settings in the tag tell", async () => {
    // Profile 2, compatible with it, level 120, with one byte of limits.
    const hvcC = [1, 2, 0x20, 0, 0, 0, 0x90, 0, 0, 0, 0, 0, 120];
    // The packet type 0: the settings of the codec.
    const bytes = flvOf(bytesOf([0x90], latin("hvc1"), hvcC));

    expect(await told(bytes)).toEqual(['video/mp4; codecs="hev1.2.4.L120.90"']);
  });
});

/** The sample description of a picture of this type, which has no boxes of its own. */
const entry = (type: string) => box(type, zeros(78));

/** An MP4 file with one picture track for each of these sample descriptions. */
const mp4Of = (...entries: Uint8Array[]) =>
  mp4WithTracks(
    ...entries.map((one) => trak({ handler: "vide", entries: [one] })),
  );

/** The entry of a picture track in this codec. */
const videoEntry = (codecId: string, ...more: readonly Uint8Array[]) =>
  element(MKV.entry, uint(MKV.type, 1), text(MKV.codec, codecId), ...more);

describe("the picture of an MKV file", () => {
  it.each([
    ["V_MPEG4/ISO/AVC", H264],
    ["V_MPEGH/ISO/HEVC", HEVC],
    ["V_VP8", VP8],
    ["V_VP9", VP9],
    ["V_AV1", AV1],
  ])("is a common profile for %s without settings", async (id, asked) => {
    expect(await told(mkvWithTracks(videoEntry(id)))).toEqual([asked]);
  });

  // The decoder has the first ones; nobody here knows the last.
  it.each(["V_MPEG4/ISO/ASP", "V_MPEG2", "V_THEORA", "V_MJPEG", "V_XYZ"])(
    "is not asked about for %s",
    async (id) => {
      expect(await told(mkvWithTracks(videoEntry(id)))).toEqual([null]);
    },
  );

  it.each([
    ["WVC1", VC1],
    ["H264", H264],
    ["XVID", null],
  ])(
    "is told by the FourCC %s that Windows has for it",
    async (code, asked) => {
      // A BITMAPINFOHEADER, whose FourCC is behind 16 bytes.
      const format = bytesOf(zeros(16), latin(code), zeros(20));
      const bytes = mkvWithTracks(
        videoEntry("V_MS/VFW/FOURCC", element(MKV.codecPrivate, format)),
      );

      expect(await told(bytes)).toEqual([asked]);
    },
  );

  it("is told of each picture track and of no other", async () => {
    const bytes = mkvWithTracks(
      videoEntry("V_MPEGH/ISO/HEVC"),
      audioEntry(),
      videoEntry("V_MPEG2"),
    );

    expect(await told(bytes)).toEqual([HEVC, null]);
  });
});

describe("the picture of an MP4 file", () => {
  it.each([
    ["avc1", H264],
    ["avc3", H264],
    ["hvc1", HEVC],
    ["hev1", HEVC],
    ["vp08", VP8],
    ["vp09", VP9],
    ["av01", AV1],
    ["vc-1", VC1],
  ])("is a common profile for %s without settings", async (type, asked) => {
    expect(await told(mp4Of(entry(type)))).toEqual([asked]);
  });

  // The header still says that there is a picture.
  it("is not asked about when its settings cannot be read", async () => {
    const tooLong = [0, 0, 1, 0, ...latin("avcC")];

    const bytes = mp4Of(box("avc1", zeros(78), tooLong));

    expect(await told(bytes)).toEqual([null]);
  });

  // The decoder has the first; nobody here knows the others.
  it.each(["mp4v", "s263", "jpeg", "encv", "xyz1"])(
    "is not asked about for %s",
    async (type) => {
      expect(await told(mp4Of(entry(type)))).toEqual([null]);
    },
  );

  it("is told of each picture track", async () => {
    const bytes = mp4Of(entry("hvc1"), entry("mp4v"));

    expect(await told(bytes)).toEqual([HEVC, null]);
  });
});
