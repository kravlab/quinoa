// The text of every on-screen feedback message (SUB-37).
import { describe, expect, it } from "vitest";

import { feedbackText } from "./feedback-text.ts";

describe("feedbackText", () => {
  it.each([
    [1, 300, "Track 1 offset +0.3 s"],
    [2, -100, "Track 2 offset -0.1 s"],
    [1, 0, "Track 1 offset +0.0 s"],
    [2, 23_125, "Track 2 offset +23.125 s"],
  ] as const)(
    "names Track %i and its offset of %i ms",
    (track, offsetMs, text) => {
      expect(
        feedbackText({
          code: "sub.offset-changed",
          params: { track, offsetMs },
        }),
      ).toBe(text);
    },
  );

  it.each([
    [1, "25", "23.976", "Track 1 frame rate 25 → 23.976"],
    [2, "24", null, "Track 2 frame rate 24 → not set"],
    [1, null, "60", "Track 1 frame rate not set → 60"],
    [2, null, null, "Track 2 frame rate not set → not set"],
  ] as const)(
    "names Track %i and both frame rates: %s, %s",
    (track, source, target, text) => {
      expect(
        feedbackText({
          code: "sub.frame-rate-changed",
          params: { track, source, target },
        }),
      ).toBe(text);
    },
  );

  it("names the new Audio track and nothing else", () => {
    expect(
      feedbackText({
        code: "play.audio-track-changed",
        params: { number: 2, language: "en", name: "Dub" },
      }),
    ).toBe("English · Dub");
  });
});
