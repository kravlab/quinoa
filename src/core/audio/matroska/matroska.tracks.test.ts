// What the header of an MKV says about its Audio tracks.
import { describe, expect, it } from "vitest";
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

/** The Audio tracks of an MKV whose Tracks element has these entries. */
const tracksOf = async (...entries: readonly Uint8Array[]) =>
  (
    await readAudioHeader(
      new FakePickedFile("film.mkv", mkvWithTracks(...entries)),
    )
  )?.tracks;

/** The one Audio track of an MKV whose entry has these elements besides. */
const trackWith = async (...more: readonly Uint8Array[]) =>
  (await tracksOf(audioEntry(...more)))?.[0];

describe("the Audio tracks of an MKV", () => {
  it("have language, name, codec, channels and the default mark", async () => {
    expect(
      await tracksOf(
        audioEntry(
          text(MKV.language, "en"),
          text(MKV.name, "Комментарий"),
          uint(MKV.isDefault, 0),
        ),
      ),
    ).toEqual([
      {
        number: 1,
        language: "en",
        name: "Комментарий",
        codec: "AC-3",
        channels: 6,
        isDefault: false,
        mimeType: 'audio/mp4; codecs="ac-3"',
      },
    ]);
  });

  it("are English when no element tells the language", async () => {
    expect(await trackWith()).toMatchObject({ language: "en" });
  });

  it.each([
    ["eng", "en"],
    ["ger", "de"],
    ["deu", "de"],
    ["fre-ca", "fr-CA"],
    ["pt-br", "pt-BR"],
    ["zxx", "zxx"],
    ["eng\0\0", "en"],
  ])("bring the language %j to one form", async (told, language) => {
    expect(await trackWith(text(MKV.language, told))).toMatchObject({
      language,
    });
  });

  it.each(["und", "und-Latn", "", "en_US", "e"])(
    "have no language when the file tells %j",
    async (told) => {
      expect(await trackWith(text(MKV.language, told))).toMatchObject({
        language: null,
      });
    },
  );

  it("are default when no element tells that they are not", async () => {
    expect(await trackWith()).toMatchObject({ isDefault: true });
  });

  it.each([
    ["pt-BR", "por", "pt-BR"],
    ["und", "por", null],
  ])(
    "have the language %j of the BCP 47 element, not %j",
    async (bcp47, old, language) => {
      expect(
        await trackWith(
          text(MKV.languageBcp47, bcp47),
          text(MKV.language, old),
        ),
      ).toMatchObject({ language });
    },
  );

  it("have no name when there is no element for it", async () => {
    expect(await trackWith()).toMatchObject({ name: null });
  });

  it.each([
    ["an empty name", "", null],
    ["a name of spaces", "  ", null],
    ["spaces around a name", " Dub ", "Dub"],
  ])("are without %s", async (_what, told, name) => {
    expect(await trackWith(text(MKV.name, told))).toMatchObject({ name });
  });

  it("have no name when its bytes are not UTF-8", async () => {
    expect(await trackWith(element(MKV.name, [0xc4, 0xf3]))).toMatchObject({
      name: null,
    });
  });

  it("have no language when its bytes are not UTF-8", async () => {
    expect(await trackWith(element(MKV.language, [0xc4]))).toMatchObject({
      language: null,
    });
  });

  it("are numbered among themselves, whatever is between them", async () => {
    const video = element(MKV.entry, uint(MKV.type, 1));
    const subtitles = element(MKV.entry, uint(MKV.type, 17));

    expect(
      await tracksOf(
        subtitles,
        audioEntry(text(MKV.name, "One")),
        video,
        audioEntry(text(MKV.name, "Two")),
        element(MKV.void, [0, 0]),
        audioEntry(text(MKV.name, "Three")),
      ),
    ).toMatchObject([
      { number: 1, name: "One" },
      { number: 2, name: "Two" },
      { number: 3, name: "Three" },
    ]);
  });

  it("are an empty list in a video without sound", async () => {
    expect(await tracksOf(element(MKV.entry, uint(MKV.type, 1)))).toEqual([]);
  });
});
