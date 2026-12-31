// What the user reads for an Audio track.
import { describe, expect, it } from "vitest";

import { audioTrack } from "../../core/testing/audio-tracks.ts";
import { audioTrackDetails, audioTrackText } from "./audio-track-text.ts";

describe("audioTrackText", () => {
  it("names the language and the name", () => {
    expect(audioTrackText({ number: 2, language: "en", name: "Dub" })).toBe(
      "English · Dub",
    );
  });

  it("names the language alone when there is no name", () => {
    expect(audioTrackText({ number: 1, language: "en", name: null })).toBe(
      "English",
    );
  });

  it("gives the name alone when there is no language", () => {
    expect(audioTrackText({ number: 1, language: null, name: "Dub" })).toBe(
      "Dub",
    );
  });

  it("calls a track with neither by its number", () => {
    expect(audioTrackText({ number: 4, language: null, name: null })).toBe(
      "Audio 4",
    );
  });

  it("names a language with its region", () => {
    expect(audioTrackText({ number: 1, language: "pt-BR", name: null })).toBe(
      "Brazilian Portuguese",
    );
  });

  it("gives the code of a language that has no known name (D9)", () => {
    expect(audioTrackText({ number: 1, language: "qaa", name: null })).toBe(
      "qaa",
    );
  });

  it("gives a malformed language code as it is", () => {
    expect(audioTrackText({ number: 1, language: "e", name: "Dub" })).toBe(
      "e · Dub",
    );
  });

  // A file may call its track anything, also like a parameter.
  it("leaves a name alone that looks like a parameter", () => {
    expect(
      audioTrackText({ number: 1, language: "en", name: "{name} {language}" }),
    ).toBe("English · {name} {language}");
  });
});

describe("audioTrackDetails", () => {
  it.each([
    [1, "AAC, mono"],
    [2, "AAC, stereo"],
    [6, "AAC, 5.1"],
    [8, "AAC, 7.1"],
    [4, "AAC, 4 channels"],
    [null, "AAC"],
  ])("tells the codec and %s channels", (channels, text) => {
    expect(audioTrackDetails(audioTrack(1, { channels }))).toBe(text);
  });

  it("says that the browser cannot play it", () => {
    const track = audioTrack(3, {
      codec: "AC-3",
      channels: 6,
      playable: false,
    });

    expect(audioTrackDetails(track)).toBe(
      "AC-3, 5.1 — not supported by the browser",
    );
  });
});
