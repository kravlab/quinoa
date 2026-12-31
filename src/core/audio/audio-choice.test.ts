// Which Audio track a video opens with: the six rules, in their order.
import { describe, expect, it } from "vitest";
import { audioTrack } from "../testing/audio-tracks.ts";
import { chooseAudioTrack } from "./audio-choice.ts";

describe("chooseAudioTrack", () => {
  it("takes the first Audio track that can be played when nothing else tells", () => {
    const tracks = [audioTrack(1, { playable: false }), audioTrack(2)];

    expect(chooseAudioTrack(tracks)).toBe(tracks[1]);
  });

  it("takes the default one before the first one", () => {
    const tracks = [
      audioTrack(1),
      audioTrack(2, { isDefault: true, playable: false }),
      audioTrack(3, { isDefault: true }),
    ];

    expect(chooseAudioTrack(tracks)).toBe(tracks[2]);
  });

  it("takes the first one of the preferred language before the default one", () => {
    const tracks = [
      audioTrack(1, { isDefault: true }),
      audioTrack(2, { language: "en", playable: false }),
      audioTrack(3, { language: "en" }),
      audioTrack(4, { language: "en" }),
    ];

    expect(
      chooseAudioTrack(tracks, undefined, { language: "en", name: "Dub" }),
    ).toBe(tracks[2]);
  });

  it("takes the default one of the preferred language before its first one", () => {
    const tracks = [
      audioTrack(1, { language: "de", isDefault: true }),
      audioTrack(2, { language: "en" }),
      audioTrack(3, { language: "en", isDefault: true, playable: false }),
      audioTrack(4, { language: "en", isDefault: true }),
    ];

    expect(
      chooseAudioTrack(tracks, undefined, { language: "en", name: "Dub" }),
    ).toBe(tracks[3]);
  });

  it.each([
    { name: "Dub", number: 4 },
    // Without a name it means the one without a name, not any of the language.
    { name: null, number: 5 },
  ])(
    "takes the one of the preferred language and name $name before the default one",
    ({ name, number }) => {
      const tracks = [
        audioTrack(1, { language: "en", name: "Commentary", isDefault: true }),
        audioTrack(2, { language: "de", name: "Dub" }),
        audioTrack(3, { language: "en", name: "Dub", playable: false }),
        audioTrack(4, { language: "en", name: "Dub" }),
        audioTrack(5, { language: "en" }),
      ];

      expect(
        chooseAudioTrack(tracks, undefined, { language: "en", name })?.number,
      ).toBe(number);
    },
  );

  it("does not take a missing language for the preferred one", () => {
    const tracks = [
      audioTrack(1, { language: "de" }),
      audioTrack(2),
      audioTrack(3, { language: "de", isDefault: true }),
    ];

    expect(
      chooseAudioTrack(tracks, undefined, { language: null, name: "Dub" }),
    ).toBe(tracks[2]);
  });

  // D1 of the specification.
  it("goes by the name alone when the preference has no language", () => {
    const tracks = [
      audioTrack(1, { isDefault: true }),
      audioTrack(2, { language: "en", name: "Dub" }),
      audioTrack(3, { name: "Dub" }),
    ];
    const preference = { language: null, name: "Dub" };

    // One without a language as well comes before that.
    expect(chooseAudioTrack(tracks, undefined, preference)).toBe(tracks[2]);
    expect(chooseAudioTrack(tracks.slice(0, 2), undefined, preference)).toBe(
      tracks[1],
    );
  });

  it.each([
    { what: "the remembered one before all others", remembered: 2, number: 2 },
    { what: "another one for one it cannot play", remembered: 3, number: 1 },
    { what: "another one for one that is missing", remembered: 9, number: 1 },
  ])("takes $what", ({ remembered, number }) => {
    const tracks = [
      audioTrack(1, { language: "en", name: "Dub", isDefault: true }),
      audioTrack(2),
      audioTrack(3, { playable: false }),
    ];

    expect(
      chooseAudioTrack(tracks, remembered, { language: "en", name: "Dub" })
        ?.number,
    ).toBe(number);
  });

  it("takes none when none can be played", () => {
    const tracks = [audioTrack(1, { language: "en", playable: false })];

    expect(
      chooseAudioTrack(tracks, 1, { language: "en", name: null }),
    ).toBeNull();
    expect(chooseAudioTrack([])).toBeNull();
  });
});
