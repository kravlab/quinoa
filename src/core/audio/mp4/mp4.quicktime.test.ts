// The sample descriptions of sound in QuickTime files: later versions have more
// fields in front of their boxes, and the box of the codec can be in a `wave` box.
import { describe, expect, it } from "vitest";
import { bigEndian } from "../../testing/bytes.ts";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  box,
  esds,
  mp4WithTracks,
  soundFields,
  trak,
  zeros,
} from "../../testing/mp4-file.ts";
import { readAudioHeader } from "../audio-header.ts";

/** The one Audio track of a file with this sample description. */
const trackOf = async (entry: Uint8Array) =>
  (
    await readAudioHeader(
      new FakePickedFile("film.mov", mp4WithTracks(trak({ entries: [entry] }))),
    )
  )?.tracks[0];

/** An `esds` box for HE-AAC with one channel. */
const HE_AAC = esds(0x40, [0x2b, 0x09, 0x88]);

const HE_AAC_MONO = {
  ...{ codec: "AAC", channels: 1, mimeType: 'audio/mp4; codecs="mp4a.40.5"' },
};

describe("a sample description of QuickTime", () => {
  it("has 16 more bytes of fields in version 1", async () => {
    const entry = box("mp4a", soundFields(2, 1), zeros(16), HE_AAC);

    expect(await trackOf(entry)).toMatchObject(HE_AAC_MONO);
  });

  it.each([
    ["8", box("\0\0\0\0")],
    ["0", zeros(8)],
  ])(
    "can have the box of its codec in a wave box that a box of type 0 and size %s ends",
    async (_size, last) => {
      const wave = box(
        "wave",
        box("frma", [0x6d, 0x70, 0x34, 0x61]),
        box("mp4a", zeros(4)),
        HE_AAC,
        last,
      );
      const entry = box("mp4a", soundFields(2, 1), zeros(16), wave);

      expect(await trackOf(entry)).toMatchObject(HE_AAC_MONO);
    },
  );

  it("has the channels in a field of its own in version 2", async () => {
    // What it has in the field of version 0 is always 3.
    const fields = (channels: number) => [
      soundFields(3, 2),
      [0, 0, 0, 72],
      zeros(8),
      bigEndian(channels, 4),
      zeros(20),
    ];

    expect(await trackOf(box("lpcm", ...fields(6)))).toMatchObject({
      ...{ codec: "PCM", channels: 6 },
    });
    expect(await trackOf(box("mp4a", ...fields(6), HE_AAC))).toMatchObject(
      HE_AAC_MONO,
    );
  });

  it("has no more fields in an MP4, whose stsd box has the version 1", async () => {
    const entry = box("mp4a", soundFields(2, 1), HE_AAC);
    const file = mp4WithTracks(trak({ entries: [entry], entriesVersion: 1 }));

    const header = await readAudioHeader(new FakePickedFile("film.mp4", file));

    expect(header?.tracks).toMatchObject([HE_AAC_MONO]);
  });
});
