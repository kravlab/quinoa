// What the header of an MP4 or QuickTime file says about its Audio tracks.
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import {
  box,
  latin,
  mdhd,
  mp4WithTracks,
  packed,
  trak,
  zeros,
} from "../../testing/mp4-file.ts";
import { srtBytes as utf8 } from "../../testing/srt-file.ts";
import { readAudioHeader } from "../audio-header.ts";

/** The Audio tracks of an MP4 whose `moov` box has these boxes. */
const tracksOf = async (...boxes: readonly Uint8Array[]) =>
  (
    await readAudioHeader(
      new FakePickedFile("film.mp4", mp4WithTracks(...boxes)),
    )
  )?.tracks;

describe("the Audio tracks of an MP4", () => {
  it("have language, codec, channels and the default mark", async () => {
    expect(await tracksOf(trak())).toEqual([
      {
        number: 1,
        language: "en",
        name: null,
        codec: "AC-3",
        channels: 6,
        isDefault: true,
        mimeType: 'audio/mp4; codecs="ac-3"',
      },
    ]);
  });

  it("are numbered among themselves, whatever is between them", async () => {
    const video = trak({ handler: "vide" });
    const subtitles = trak({ handler: "sbtl", entries: [] });

    expect(
      await tracksOf(
        subtitles,
        trak({ media: [mdhd(packed("eng"))] }),
        video,
        trak({ media: [mdhd(packed("rus"))] }),
        box("free", zeros(3)),
        trak({ media: [mdhd(packed("ger"))] }),
      ),
    ).toMatchObject([
      { number: 1, language: "en" },
      { number: 2, language: "ru" },
      { number: 3, language: "de" },
    ]);
  });

  it.each([
    ["Комментарий", "Комментарий"],
    ["Dub\0\0", "Dub"],
    [" Dub ", "Dub"],
    ["", null],
    ["  ", null],
  ])("have the name of the user data, %j", async (told, name) => {
    const named = box("udta", box("name", utf8(told)));

    expect(await tracksOf(trak({ more: [named] }))).toMatchObject([{ name }]);
  });

  it("have the name of a list of user data that four zero bytes end", async () => {
    const named = box("udta", box("name", latin("Dub")), zeros(4));

    expect(await tracksOf(trak({ more: [named] }))).toMatchObject([
      { name: "Dub" },
    ]);
  });

  it.each([
    [0, "en"],
    [11, "ja"],
    [32, "ru"],
    [94, "eo"],
    [95, null],
    [127, null],
    [128, "cy"],
    [151, "nn"],
    [152, null],
    [0x3ff, null],
    [0x7fff, null],
    [packed("und"), null],
    [packed("fre"), "fr"],
  ])("have for the language code %i %j", async (code, language) => {
    expect(await tracksOf(trak({ media: [mdhd(code)] }))).toMatchObject([
      { language },
    ]);
  });

  it.each([
    ["pt-BR\0", "pt-BR"],
    ["zh-Hant\0", "zh-Hant"],
    ["en", "en"],
    ["no language\0", "ru"],
    ["", "ru"],
  ])("have the extended language %j when it is one", async (told, language) => {
    const media = [mdhd(packed("rus")), box("elng", zeros(4), latin(told))];

    expect(await tracksOf(trak({ media }))).toMatchObject([{ language }]);
  });

  it("have the language of an mdhd box with times of 64 bits", async () => {
    const long = box("mdhd", [1], zeros(31), [0x4a, 0xb3], zeros(2));

    // 0x4ab3 is "rus": 18, 21 and 19 in 5 bits each.
    expect(await tracksOf(trak({ media: [long] }))).toMatchObject([
      { language: "ru" },
    ]);
  });

  it.each([
    [0b0111, true],
    [0b0001, true],
    [0b0110, false],
  ])("are default by the enabled flag alone (%i)", async (flags, isDefault) => {
    expect(await tracksOf(trak({ flags }))).toMatchObject([{ isDefault }]);
  });
});
