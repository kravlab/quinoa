// The codecs and channels of the Audio tracks of an MP4 or QuickTime file.
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  box,
  esds,
  mp4WithTracks,
  soundEntry,
  trak,
  zeros,
} from "../../testing/mp4-file.ts";
import { readAudioHeader } from "../audio-header.ts";

/** The one Audio track of an MP4 with this sample description. */
const trackOf = async (entry: Uint8Array) =>
  (
    await readAudioHeader(
      new FakePickedFile("film.mp4", mp4WithTracks(trak({ entries: [entry] }))),
    )
  )?.tracks[0];

const HE_AAC_MONO = {
  ...{ codec: "AAC", channels: 1, mimeType: `audio/mp4; codecs="mp4a.40.5"` },
};

describe("the codec of an Audio track in MP4", () => {
  it.each([
    ["ac-3", "AC-3", 'audio/mp4; codecs="ac-3"'],
    ["ec-3", "E-AC-3", 'audio/mp4; codecs="ec-3"'],
    ["Opus", "Opus", 'audio/webm; codecs="opus"'],
    ["fLaC", "FLAC", 'audio/mp4; codecs="flac"'],
    ["alac", "ALAC", 'audio/mp4; codecs="alac"'],
    ["dtsc", "DTS", 'audio/mp4; codecs="dtsc"'],
    ["dtsh", "DTS", 'audio/mp4; codecs="dtsc"'],
    ["dtsl", "DTS", 'audio/mp4; codecs="dtsc"'],
    ["dtse", "DTS", 'audio/mp4; codecs="dtsc"'],
    ["dtsx", "DTS", 'audio/mp4; codecs="dtsc"'],
    ["mlpa", "TrueHD", 'audio/mp4; codecs="mlpa"'],
    [".mp3", "MP3", "audio/mpeg"],
    ["ms\0U", "MP3", "audio/mpeg"],
    ["twos", "PCM", 'audio/wav; codecs="1"'],
    ["sowt", "PCM", 'audio/wav; codecs="1"'],
    ["raw ", "PCM", 'audio/wav; codecs="1"'],
    ["NONE", "PCM", 'audio/wav; codecs="1"'],
    ["in24", "PCM", 'audio/wav; codecs="1"'],
    ["in32", "PCM", 'audio/wav; codecs="1"'],
    ["fl32", "PCM", 'audio/wav; codecs="1"'],
    ["fl64", "PCM", 'audio/wav; codecs="1"'],
    ["lpcm", "PCM", 'audio/wav; codecs="1"'],
    ["ipcm", "PCM", 'audio/wav; codecs="1"'],
    ["fpcm", "PCM", 'audio/wav; codecs="1"'],
    ["Qclp", "Qclp", null],
    ["enca", "enca", null],
  ])("%j is %s", async (type, codec, mimeType) => {
    expect(await trackOf(soundEntry(type, 2))).toMatchObject({
      ...{ codec, mimeType, channels: 2 },
    });
  });

  it.each([
    [0x40, "AAC", 'audio/mp4; codecs="mp4a.40.2"'],
    [0x66, "AAC", 'audio/mp4; codecs="mp4a.40.2"'],
    [0x67, "AAC", 'audio/mp4; codecs="mp4a.40.2"'],
    [0x68, "AAC", 'audio/mp4; codecs="mp4a.40.2"'],
    [0x69, "MP3", "audio/mpeg"],
    [0x6b, "MP3", "audio/mpeg"],
    [0xa5, "AC-3", 'audio/mp4; codecs="ac-3"'],
    [0xa6, "E-AC-3", 'audio/mp4; codecs="ec-3"'],
    [0xa9, "DTS", 'audio/mp4; codecs="dtsc"'],
    [0xdd, "mp4a", null],
  ])(
    "is told for mp4a by the object type %i: %s",
    async (type, codec, mimeType) => {
      expect(
        await trackOf(soundEntry("mp4a", 2, esds(type, null))),
      ).toMatchObject({
        ...{ codec, mimeType, channels: 2 },
      });
    },
  );

  it.each([
    // AAC-LC with 48000 Hz, HE-AAC and HE-AAC v2 with 24000 Hz.
    ["AAC-LC, mono", [0x11, 0x88], "mp4a.40.2", 1],
    ["AAC-LC, 5.1", [0x11, 0xb0], "mp4a.40.2", 6],
    ["HE-AAC, stereo", [0x2b, 0x11, 0x88], "mp4a.40.5", 2],
    ["HE-AAC v2, stored as mono", [0xeb, 0x09, 0x88], "mp4a.40.29", 2],
    ["channels that only the sound tells", [0x11, 0x80], "mp4a.40.2", 3],
    ["a config that is cut off", [0x11], "mp4a.40.2", 3],
  ])(
    "has type and channels of the config: %s",
    async (_what, config, type, channels) => {
      expect(
        await trackOf(soundEntry("mp4a", 3, esds(0x40, config))),
      ).toMatchObject({
        ...{ codec: "AAC", channels, mimeType: `audio/mp4; codecs="${type}"` },
      });
    },
  );

  it("is told by descriptors whose sizes take four bytes, as FFmpeg writes them", async () => {
    const box = esds(0x40, [0x2b, 0x09, 0x88], [0, 1, 0], 4);

    expect(await trackOf(soundEntry("mp4a", 2, box))).toMatchObject(
      HE_AAC_MONO,
    );
  });

  it.each([
    ["the stream it depends on", [0, 1, 0x80, 0, 2]],
    ["a URL", [0, 1, 0x40, 2, 0x61, 0x62]],
    ["a long URL", [0, 1, 0x40, 200, ...zeros(200)]],
    ["the stream of its clock", [0, 1, 0x20, 0, 2]],
    ["all of them", [0, 1, 0xe0, 0, 2, 1, 0x61, 0, 2]],
  ])("is told behind a stream that names %s", async (_what, start) => {
    const box = esds(0x40, [0x2b, 0x09, 0x88], start, 2);

    expect(await trackOf(soundEntry("mp4a", 2, box))).toMatchObject(
      HE_AAC_MONO,
    );
  });

  it.each([
    ["no stream", box("esds", zeros(4))],
    ["another descriptor", box("esds", zeros(4), [6, 1, 2])],
    ["a stream that is empty", box("esds", zeros(4), [3, 0])],
    ["a decoder that is empty", box("esds", zeros(4), [3, 5, 0, 1, 0, 4, 0])],
    ["a stream without a size", box("esds", zeros(4), [3])],
    ["a URL without a length", box("esds", zeros(4), [3, 3, 0, 1, 0x40])],
    ["a size of too many bytes", esds(0x69, null, [0, 1, 0], 5)],
  ])("is AAC-LC for mp4a when esds has %s", async (_what, damaged) => {
    expect(await trackOf(soundEntry("mp4a", 2, damaged))).toMatchObject({
      ...{ codec: "AAC", channels: 2 },
      mimeType: `audio/mp4; codecs="mp4a.40.2"`,
    });
  });

  /** The start of a dfLa box, up to the sample rate of 48000 Hz. */
  const FLAC_START = [0, 0, 0, 0, 0x80, 0, 0, 34, ...zeros(10), 0x0b, 0xb8];

  it.each([
    ["ac-3", "dac3", "mono", [0x10, 0x08, 0], 1],
    ["ac-3", "dac3", "stereo with LFE", [0x10, 0x14, 0], 3],
    ["ec-3", "dec3", "5.1", [0x0c, 0, 0x20, 0x0f, 0], 6],
    // One dependent substream, which has the pair at the back.
    ["ec-3", "dec3", "7.1", [0x0c, 0, 0x20, 0x0f, 0x02, 0x02], 8],
    // One with a second LFE.
    ["ec-3", "dec3", "5.2", [0x0c, 0, 0x20, 0x0f, 0x03, 0], 7],
    ["Opus", "dOps", "5.1", [0, 6, ...zeros(9)], 6],
    ["Opus", "dOps", "no", [0, 0, ...zeros(9)], 2],
    ["fLaC", "dfLa", "5.1", [...FLAC_START, 0x0b, 0x70], 6],
    ["fLaC", "dfLa", "cut off", FLAC_START, 2],
    ["alac", "alac", "cut off", zeros(13), 2],
    ["alac", "alac", "7.1", [...zeros(13), 8, ...zeros(14)], 8],
    // The centre and the LFE alone, and the pairs in front and at the sides.
    ["dtsh", "ddts", "5.1", [...zeros(17), 0x00, 0x0f, 0], 6],
    ["dtsc", "ddts", "no", zeros(20), 2],
    ["ac-3", "dec3", "another", [0x0c, 0, 0x20, 0x0f, 0], 2],
  ])(
    "in %s has the channels of %s: %s",
    async (type, name, _what, content, channels) => {
      expect(
        await trackOf(
          soundEntry(type, 2, box("free"), box(name, [...content])),
        ),
      ).toMatchObject({ channels });
    },
  );

  it("has no channels when the file does not tell", async () => {
    expect(await trackOf(soundEntry("sowt", 0))).toMatchObject({
      channels: null,
    });
  });
});
