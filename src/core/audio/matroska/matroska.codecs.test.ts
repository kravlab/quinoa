// The codecs and channels of the Audio tracks of an MKV or WebM.
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  element,
  mkvWithTracks,
  MKV,
  text,
  uint,
} from "../../testing/mkv-file.ts";
import { readAudioHeader } from "../audio-header.ts";

/** The one Audio track of an MKV with this codec, and these elements besides. */
const trackOf = async (codec: string, ...more: readonly Uint8Array[]) =>
  (
    await readAudioHeader(
      new FakePickedFile(
        "film.mkv",
        mkvWithTracks(
          element(
            MKV.entry,
            uint(MKV.type, 2),
            text(MKV.codec, codec),
            ...more,
          ),
        ),
      ),
    )
  )?.tracks[0];

describe("the codec of an Audio track in MKV", () => {
  it.each([
    ["A_MPEG/L3", "MP3", "audio/mpeg"],
    ["A_MPEG/L2", "MP2", 'audio/mpeg; codecs="mp2"'],
    ["A_AC3", "AC-3", 'audio/mp4; codecs="ac-3"'],
    ["A_AC3/BSID9", "AC-3", 'audio/mp4; codecs="ac-3"'],
    ["A_EAC3", "E-AC-3", 'audio/mp4; codecs="ec-3"'],
    ["A_DTS", "DTS", 'audio/mp4; codecs="dtsc"'],
    ["A_DTS/LOSSLESS", "DTS", 'audio/mp4; codecs="dtsc"'],
    ["A_TRUEHD", "TrueHD", 'audio/mp4; codecs="mlpa"'],
    ["A_OPUS", "Opus", 'audio/webm; codecs="opus"'],
    ["A_VORBIS", "Vorbis", 'audio/webm; codecs="vorbis"'],
    ["A_FLAC", "FLAC", 'audio/mp4; codecs="flac"'],
    ["A_ALAC", "ALAC", 'audio/mp4; codecs="alac"'],
    ["A_PCM/INT/LIT", "PCM", 'audio/wav; codecs="1"'],
    ["A_PCM/FLOAT/IEEE", "PCM", 'audio/wav; codecs="1"'],
    ["A_TTA1", "A_TTA1", null],
    ["A_AC3X", "A_AC3X", null],
  ])("%s is %s", async (id, codec, mimeType) => {
    expect(await trackOf(id)).toMatchObject({ codec, mimeType });
  });

  it.each([
    ["the type in CodecPrivate", [0x2b, 0x11, 0x88], "mp4a.40.5"],
    ["AAC-LC without CodecPrivate", null, "mp4a.40.2"],
    ["AAC-LC for a CodecPrivate that is cut off", [0x2b], "mp4a.40.2"],
  ])("asks for AAC by %s", async (_what, config, type) => {
    const more = config ? [element(MKV.codecPrivate, config)] : [];
    expect(await trackOf("A_AAC", ...more)).toMatchObject({
      codec: "AAC",
      mimeType: `audio/mp4; codecs="${type}"`,
    });
  });

  it("counts one channel when no element tells how many", async () => {
    expect(await trackOf("A_AAC")).toMatchObject({ channels: 1 });
  });

  it("counts two channels for HE-AAC v2, which is stored as one", async () => {
    // Type 29 (HE-AAC v2), 24000 Hz, channel configuration 1.
    const config = element(MKV.codecPrivate, [0xeb, 0x09, 0x88]);

    expect(await trackOf("A_AAC", config)).toMatchObject({
      channels: 2,
      mimeType: 'audio/mp4; codecs="mp4a.40.29"',
    });
  });
});

/** An Audio track in "A_MS/ACM" whose CodecPrivate, if any, holds `bytes`. */
const acmTrack = (bytes: readonly number[] | null) =>
  trackOf("A_MS/ACM", ...(bytes ? [element(MKV.codecPrivate, bytes)] : []));

// CodecPrivate is a WAVEFORMATEX, which starts with the number of the format, the
// low byte first.
describe("the codec of an A_MS/ACM track in MKV", () => {
  const AAC = 'audio/mp4; codecs="mp4a.40.2"';

  it.each([
    [0x0001, "PCM", 'audio/wav; codecs="1"'],
    [0x0003, "PCM", 'audio/wav; codecs="1"'],
    [0x0050, "MP2", 'audio/mpeg; codecs="mp2"'],
    [0x0055, "MP3", "audio/mpeg"],
    [0x00ff, "AAC", AAC],
    [0x1600, "AAC", AAC],
    [0x1610, "AAC", AAC],
    [0x2000, "AC-3", 'audio/mp4; codecs="ac-3"'],
    [0x2001, "DTS", 'audio/mp4; codecs="dtsc"'],
    [0x4143, "AAC", AAC],
    [0x566f, "Vorbis", 'audio/webm; codecs="vorbis"'],
    [0x706d, "AAC", AAC],
    [0xa106, "AAC", AAC],
    [0xf1ac, "FLAC", 'audio/mp4; codecs="flac"'],
  ])("is told by the format number %i: %s", async (format, codec, mimeType) => {
    expect(await acmTrack([format & 0xff, format >> 8, 2, 0])).toMatchObject({
      codec,
      mimeType,
    });
  });

  it.each([
    ["there is no CodecPrivate", null],
    ["CodecPrivate is empty", []],
    ["CodecPrivate is too short for a number", [0x55]],
    ["no codec is known by the number, 0x0006 of A-law", [0x06, 0x00]],
    [
      "the number is 0x704f of Opus, which Chromium does not play here",
      [0x4f, 0x70],
    ],
    ["the bytes of a known number are swapped", [0x00, 0x55]],
    ["the number is that of WAVE_FORMAT_EXTENSIBLE", [0xfe, 0xff]],
  ])("is unknown when %s", async (_what, bytes) => {
    expect(await acmTrack(bytes)).toMatchObject({
      codec: "A_MS/ACM",
      mimeType: null,
    });
  });
});
