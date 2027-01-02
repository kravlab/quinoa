import { describe, expect, it } from "vitest";
import { audioTrack } from "../testing/audio-tracks.ts";
import { isSilent } from "./audio-track.ts";

describe("isSilent", () => {
  const playable = audioTrack(1);
  const unplayable = audioTrack(2, { playable: false });

  it.each([
    { video: "no Audio track", tracks: [], silent: false },
    {
      video: "only ones that cannot be played",
      tracks: [unplayable],
      silent: true,
    },
    {
      video: "one that can be played",
      tracks: [unplayable, playable],
      silent: false,
    },
  ])("is $silent for a video with $video", ({ tracks, silent }) => {
    expect(isSilent(tracks)).toBe(silent);
  });
});
