// What the remembered Video state and the Translation pop-up do together (POP-7,
// POP-8, POP-23, STORE-6, STORE-7, STORE-11), through the app.
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import { settled } from "./testing/app-harness.ts";
import { clickWord, cues, popUpOf, withWords } from "./testing/clicked-word.ts";
import { playbackOf, playbackSessionOf } from "./testing/open-video.ts";
import { srtBytes } from "./testing/srt-file.ts";
import { recordOf, storedOf, visitWith } from "./testing/stored-video.ts";
import { rememberedTrack } from "./testing/tracks-harness.ts";

describe("a click on a Word of a playing video", () => {
  // A browser may have gone on since its last report when it pauses.
  it("writes the time of the click, however late the engine stops", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    harness.engine.advance(500);
    harness.engine.pauseLate(40);

    clickWord(harness, "panic");
    await settled();

    expect(playbackOf(harness)).toMatchObject({ timeMs: 2500, paused: true });
    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(2500);
  });
});

describe("a seek while the pop-up is open", () => {
  it("closes it, plays nothing and writes the new position", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 7000 } });
    await settled();

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness)).toMatchObject({ timeMs: 7000, paused: true });
    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content.positionMs).toBe(7000);
  });
});

describe("opening the same video again while the pop-up is open", () => {
  it("has no pop-up, is paused at its position and plays nothing", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    harness.engine.advance(500);
    clickWord(harness, "panic");
    const before = playbackSessionOf(harness);
    const play = vi.spyOn(harness.engine, "play");

    await harness.open("Episode 1.mp4");

    expect(harness.engines).toHaveLength(2);
    expect(popUpOf(harness)).toBeNull();
    expect(read(before.popUp)).toBeNull();
    expect(play).not.toHaveBeenCalled();
    expect(playbackOf(harness)).toMatchObject({ timeMs: 2500, paused: true });
  });
});

describe("a Subtitle track rebuilt from a Video state", () => {
  it("has Words that open the pop-up", async () => {
    const bytes = srtBytes(cues("Don't panic", "Go home"));
    const harness = await visitWith(
      recordOf("Episode 1.mp4", {
        positionMs: 2000,
        tracks: { 1: rememberedTrack({ bytes }), 2: null },
      }),
    );
    await harness.open("Episode 1.mp4");

    const word = clickWord(harness, "panic");

    expect(popUpOf(harness)?.word).toBe(word);
  });
});
