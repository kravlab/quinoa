// Which files the decoder of old formats might have a picture of (ADR 0005), told of
// every video fixture there is, of copies without their picture and of other files.
import { describe, expect, it } from "vitest";
import { convertiblePictures } from "./convertible-picture.ts";
import { bytesOf } from "./testing/bytes.ts";
import { FakePickedFile } from "./testing/fake-picked-file.ts";

/** The fixtures as data URLs, which need no server and no file system. */
const urls = import.meta.glob<string>(
  [
    "../../tests/fixtures/video/*.*",
    "../../tests/fixtures/video/old/*.*",
    "!**/not-a-video.mp4",
  ],
  { query: "?url&inline", import: "default", eager: true },
);

/** The content of a fixture, by its path behind the directory of the fixtures. */
async function load(name: string): Promise<Uint8Array> {
  const url = urls[`../../tests/fixtures/video/${name}`]!;
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

/** What is told of these bytes, under a name that says nothing. */
const picturesIn = (bytes: Uint8Array) =>
  convertiblePictures(new FakePickedFile("film", bytes));

/** Whether they may have a picture. */
const told = async (bytes: Uint8Array) => (await picturesIn(bytes)).length > 0;

/** The bytes of a text in which every character stands for one. */
const textBytes = (text: string) =>
  Uint8Array.from(text, (character) => character.charCodeAt(0));

/** `bytes` with `to` in every place of `from`, which is as long. */
function replaced(bytes: Uint8Array, from: string, to: string): Uint8Array {
  const wanted = textBytes(from);
  const copy = bytes.slice();
  for (let at = 0; at < bytes.length; at += 1) {
    if (wanted.every((byte, index) => bytes[at + index] === byte)) {
      copy.set(textBytes(to), at);
    }
  }
  return copy;
}

describe("a file that may have a picture to convert", () => {
  it.each(Object.keys(urls).map((path) => path.split("/video/")[1]!))(
    "is the fixture %s",
    async (name) => {
      expect(await told(await load(name))).toBe(true);
    },
  );

  // A recording can start anywhere, also within a packet.
  it.each([
    ["old/h264-aac.ts", 100],
    ["old/mpeg2-lpcm.m2ts", 191],
    ["old/interlaced-ac3-51.vob", 3],
  ])("is %s without its first %i bytes", async (name, count) => {
    expect(await told((await load(name)).subarray(count))).toBe(true);
  });

  it.each([
    ["MPEG-2", [0, 0, 1, 0xb3, 0x16]],
    ["MPEG-4", [0, 0, 1, 0xb0, 0x01]],
    ["H.264", [0, 0, 0, 1, 0x67, 0x64]],
    ["HEVC", [0, 0, 0, 1, 0x40, 0x01]],
  ])("is %s without a container", async (_, bytes) => {
    expect(await told(Uint8Array.from(bytes))).toBe(true);
  });

  it("is an MKV file whose tracks are described far behind", async () => {
    const [ebml, rest] = [[0x1a, 0x45, 0xdf, 0xa3], new Uint8Array(2 ** 21)];

    expect(await told(bytesOf(ebml, rest))).toBe(true);
  });

  it("is an old video of Windows in an Ogg file", async () => {
    const ogg = replaced(
      await load("old/theora-vorbis.ogv"),
      "\x80theora",
      "\x01video\0\0",
    );

    expect(await told(ogg)).toBe(true);
  });
});

describe("a file without a picture to convert", () => {
  // Each is a fixture whose picture is under the sign of something else.
  it.each([
    ["old/clock-xvid-mp3.avi", "vids", "auds"],
    ["old/mpeg4-pcm.divx", "vids", "auds"],
    ["old/wmv1-wmav1.wmv", "\xc0\xef\x19\xbc", "\x40\x9e\x69\xf8"],
    ["old/theora-vorbis.ogv", "\x80theora", "\x01vorbis"],
    ["old/h264-ac3.mkv", "V_MPEG4", "A_MPEG4"],
    ["h264-aac.mp4", "vide", "text"],
    ["old/h263-aac.3gp", "trak", "free"],
    ["old/mpeg2-dts.ts", "\0\0\x01\xe0", "\0\0\x01\xc0"],
    ["old/mpeg2-lpcm.vob", "\0\0\x01\xe0", "\0\0\x01\xc0"],
  ])("is %s with only its sound", async (name, from, to) => {
    expect(await told(replaced(await load(name), from, to))).toBe(false);
  });

  it("is an FLV file with only its sound, whatever its flags say", async () => {
    const bytes = await load("old/flv1-adpcm.flv");
    // One tag after another: its type is its first byte, its size the next three.
    for (let at = 13; at < bytes.length;) {
      if (bytes[at] === 9) bytes[at] = 8;
      const [, high = 0, middle = 0, low = 0] = bytes.subarray(at);
      at += 15 + (high << 16) + (middle << 8) + low;
    }

    expect(bytes[4]).toBe(5);
    expect(await told(bytes)).toBe(false);
  });

  it("is an MP4 file whose header is cut off", async () => {
    const bytes = await load("h264-aac.mp4");

    expect(await told(bytes.subarray(0, 200))).toBe(false);
  });

  it.each([
    ["nothing", ""],
    ["a text", "This is no video, although its name ends with avi.\n"],
    ["a text that starts as a packet does", "GGGG, the film.\n".repeat(99)],
    ["a WAV file", "RIFF\x24\0\0\0WAVEfmt \x10\0\0\0"],
    ["a WebP picture", "RIFF\x24\0\0\0WEBPVP8 "],
    ["an MP3 file", "\xff\xfb\x90\x64\0\0\0\0"],
    ["an MP3 file with a cover", "ID3\x03\0\0\0\0\x0f\x76APIC\0\0\0"],
    ["a PNG picture", "\x89PNG\r\n\x1a\n\0\0\0\rIHDR"],
    ["a ZIP file", "PK\x03\x04\x14\0\0\0"],
    ["a file of zeros", "\0".repeat(4096)],
  ])("is %s", async (_, text) => {
    expect(await told(textBytes(text))).toBe(false);
  });
});

/** The type that the browser is asked for a picture in VC-1. */
const VC1 = 'video/mp4; codecs="vc-1"';

// What the browser has to decode, as Conversion only repackages such a codec (D27).
describe("the codec of the picture that the header names", () => {
  it.each([
    ["hevc.mp4", 'video/mp4; codecs="hev1.1.6.L30.90"'],
    ["h264-aac.mp4", 'video/mp4; codecs="avc1.64000b"'],
    ["old/h264-ac3.mkv", 'video/mp4; codecs="avc1.64000b"'],
    ["old/h264-aac.flv", 'video/mp4; codecs="avc1.64000b"'],
  ])("is that of %s, in the profile that it tells", async (name, asked) => {
    expect(await picturesIn(await load(name))).toEqual([asked]);
  });

  // ffmpeg can make neither, so a clip of WMV 2 says that it is one.
  it.each([
    ["WMV3", 'video/mp4; codecs="wmv3"'],
    ["WVC1", VC1],
    ["WMVA", VC1],
    ["H264", 'video/mp4; codecs="avc1.42E01E"'],
  ])("is that of the FourCC %s of an ASF file", async (fourCc, asked) => {
    const asf = replaced(await load("old/wmv2-wmav2.asf"), "WMV2", fourCc);

    expect(await picturesIn(asf)).toEqual([asked]);
  });

  it.each([
    ["H264", 'video/mp4; codecs="avc1.42E01E"'],
    ["WMV3", 'video/mp4; codecs="wmv3"'],
  ])("is that of the FourCC %s of an AVI file", async (fourCc, asked) => {
    const avi = replaced(await load("old/clock-xvid-mp3.avi"), "XVID", fourCc);

    expect(await picturesIn(avi)).toEqual([asked]);
  });

  it.each([
    "old/clock-xvid-mp3.avi",
    "old/mpeg4-pcm.divx",
    "old/mjpeg-pcm-u8.avi",
    "old/msmpeg4v2-adpcm-ms.avi",
    "old/msmpeg4v3-adpcm-ima.avi",
    "old/wmv1-wmav1.wmv",
    "old/wmv2-wmav2.asf",
  ])("is not asked about for what the decoder has: %s", async (name) => {
    expect(await picturesIn(await load(name))).toEqual([null]);
  });
});

it("rejects when the file can no longer be read", async () => {
  const file = new FakePickedFile("film.avi");
  const cause = new Error("The file is gone.");
  file.makeUnreadable(cause);

  await expect(convertiblePictures(file)).rejects.toBe(cause);
});

it("rejects when a header behind the start can no longer be read", async () => {
  const file = new FakePickedFile("film.mp4", await load("h264-aac.mp4"));
  const cause = new Error("The file is gone.");
  const halfGone = {
    ...{ name: file.name, size: file.size },
    read: (offset: number, length: number) =>
      offset === 0 ? file.read(offset, length) : Promise.reject(cause),
  };

  await expect(convertiblePictures(halfGone)).rejects.toBe(cause);
});
