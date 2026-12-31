// The header of real files, as the script of the fixtures made them.
import { describe, expect, it } from "vitest";
import { changed } from "../testing/changed-copy.ts";
import { FakePickedFile } from "../testing/fake-picked-file.ts";
import { readAudioHeader } from "./audio-header.ts";

/** The fixtures as data URLs, which need no server and no file system. */
const urls = import.meta.glob<string>(
  "../../../tests/fixtures/video/*-audio.{mkv,mp4,webm}",
  { query: "?url&inline", import: "default", eager: true },
);

/** The content of a fixture. */
async function load(name: string): Promise<Uint8Array> {
  const url = urls[`../../../tests/fixtures/video/${name}`]!;
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

/** What the header of the file says. */
const headerOf = async (name: string, bytes: Uint8Array) =>
  (await readAudioHeader(new FakePickedFile(name, bytes)))!;

const AAC = { codec: "AAC", mimeType: 'audio/mp4; codecs="mp4a.40.2"' };
const AC3 = { codec: "AC-3", mimeType: 'audio/mp4; codecs="ac-3"' };
const OPUS = { codec: "Opus", mimeType: 'audio/webm; codecs="opus"' };

describe("the header of a generated clip", () => {
  it.each([
    ["two-audio.mkv", AAC, AAC, 2],
    ["two-audio.mp4", AAC, AAC, 2],
    ["two-audio.webm", OPUS, OPUS, 2],
    ["ac3-audio.mkv", AC3, AAC, 1],
  ])("lists the Audio tracks of %s", async (name, one, two, byDefault) => {
    const { tracks } = await headerOf(name, await load(name));

    expect(tracks).toEqual([
      {
        ...{ number: 1, language: "ru", name: "Dub", channels: 1 },
        ...{ isDefault: byDefault === 1, ...one },
      },
      {
        ...{ number: 2, language: "en", name: null, channels: 1 },
        ...{ isDefault: byDefault === 2, ...two },
      },
    ]);
  });

  it.each(["two-audio.mkv", "two-audio.webm", "ac3-audio.mkv"])(
    "lists the tracks of %s in the other order once they are changed",
    async (name) => {
      const bytes = await load(name);
      const { tracks, replacementsFor } = await headerOf(name, bytes);

      const copy = await headerOf(name, changed(bytes, replacementsFor(2)));
      expect(copy.tracks).toEqual([
        { ...tracks[1], number: 1 },
        { ...tracks[0], number: 2 },
      ]);
    },
  );

  it("enables only the chosen Audio track of two-audio.mp4", async () => {
    const bytes = await load("two-audio.mp4");
    const { tracks, replacementsFor } = await headerOf("a.mp4", bytes);

    const copy = await headerOf("a.mp4", changed(bytes, replacementsFor(1)));

    expect(copy.tracks).toEqual([
      { ...tracks[0], isDefault: true },
      { ...tracks[1], isDefault: false },
    ]);
  });

  it("makes the checksum that the file came with, when moved back", async () => {
    const bytes = await load("two-audio.mkv");
    const { replacementsFor } = await headerOf("a.mkv", bytes);
    const copy = changed(bytes, replacementsFor(2));

    const back = await headerOf("a.mkv", copy);

    expect(changed(copy, back.replacementsFor(2))).toEqual(bytes);
  });
});
