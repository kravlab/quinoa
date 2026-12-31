// Choosing an Audio track, and what is remembered of it, through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import {
  chooseAudio,
  currentAudioOf,
  followAudioFeedback,
  nextAudio,
  openWithAudio,
  storedAudio,
  withAudio,
} from "./testing/audio-tracks.ts";
import { clickWord, cues, popUpOf } from "./testing/clicked-word.ts";
import { playbackSessionOf } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";
import { nextVisit } from "./testing/stored-video.ts";

describe("play.set-audio-track", () => {
  it("lets that Audio track be heard, and remembers it for the video", async () => {
    const harness = await withAudio();

    await chooseAudio(harness, 2);

    expect(harness.engine.switches).toEqual([2]);
    expect(currentAudioOf(harness)).toBe(2);
    expect((await storedAudio(harness)).video).toEqual({
      speed: 1,
      positionMs: 0,
      tracks: { 1: null, 2: null },
      audioTrack: 2,
    });
  });

  it("tells what is heard now, once it is (SUB-37)", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();
    const { feedback } = playbackSessionOf(harness);

    await chooseAudio(harness, 2);
    expect(read(feedback)).toBeNull();

    harness.engine.settleSwitch();
    await settled();
    expect(read(feedback)).toEqual({
      code: "play.audio-track-changed",
      params: { number: 2, language: "ru", name: "Dub" },
    });
  });

  it("only remembers the one that is heard already", async () => {
    const harness = await withAudio();

    await chooseAudio(harness, 1);

    const { video, settings } = await storedAudio(harness);
    expect(video?.audioTrack).toBe(1);
    expect(settings?.audioPreference).toEqual({ language: "en", name: null });
    expect(harness.engine.switches).toEqual([]);
    expect(read(playbackSessionOf(harness).feedback)).toBeNull();
  });

  it("shares its one message with the Subtitle tracks (SUB-42)", async () => {
    const harness = await withAudio();
    await harness.pickFile(1, srtFile("one.srt"));
    await chooseAudio(harness, 2);

    harness.app.commands.run({
      id: "sub.offset-step",
      args: { track: 1, ms: 100 },
    });

    expect(read(playbackSessionOf(harness).feedback)).toEqual({
      code: "sub.offset-changed",
      params: { track: 1, offsetMs: 100 },
    });
  });

  it("leaves the Translation pop-up open (D3)", async () => {
    const harness = await withAudio();
    await harness.pickFile(1, srtFile("one.srt", cues("Don't panic", "Go")));
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 2000 } });
    clickWord(harness, "panic");

    await chooseAudio(harness, 2);

    expect(popUpOf(harness)).not.toBeNull();
  });

  it("is what the video opens with on the next visit", async () => {
    const first = await withAudio();
    await chooseAudio(first, 4);

    const second = await nextVisit(first);
    await openWithAudio(second);

    expect(currentAudioOf(second)).toBe(4);
  });

  it("does nothing while no video is open", async () => {
    const harness = new AppHarness();

    await chooseAudio(harness, 1);
    await nextAudio(harness);

    expect(harness.logger.entries).toEqual([]);
  });

  it.each([
    ["cannot be played", 3],
    ["the video does not have", 5],
  ])("does nothing for one that %s", async (_, number) => {
    const harness = await withAudio();

    await chooseAudio(harness, number);

    expect(harness.engine.switches).toEqual([]);
    expect(harness.logger.entries).toEqual([]);
    expect(await storedAudio(harness)).toEqual({});
  });
});

describe("a choice made while a switch is under way", () => {
  it("wins, and the older one leaves nothing (D2)", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();
    const told = followAudioFeedback(harness);

    await chooseAudio(harness, 2);
    await chooseAudio(harness, 4);
    expect(await storedAudio(harness)).toEqual({});
    harness.engine.settleSwitch();
    await settled();

    expect(currentAudioOf(harness)).toBe(4);
    expect(told).toEqual([4]);
    const { video, settings } = await storedAudio(harness);
    expect(video?.audioTrack).toBe(4);
    // The preference is not that of the one never heard.
    expect(settings).toBeUndefined();
  });

  it("switches back when it is the one that is still heard", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();
    const told = followAudioFeedback(harness);

    await chooseAudio(harness, 2);
    await chooseAudio(harness, 1);
    harness.engine.settleSwitch();
    await settled();

    expect(harness.engine.switches).toEqual([2, 1]);
    expect(currentAudioOf(harness)).toBe(1);
    expect(told).toEqual([1]);
    expect((await storedAudio(harness)).video?.audioTrack).toBe(1);
  });
});

describe("a switch that is under way when its session closes", () => {
  // The engine resolves the switch then, as if the Audio track were in place.
  it("leaves nothing", async () => {
    const harness = await withAudio();
    harness.engine.holdSwitches();
    const told = followAudioFeedback(harness);
    await chooseAudio(harness, 2);

    await harness.open("Episode 2.mp4");

    expect(harness.playbackSession?.fileName).toBe("Episode 2.mp4");
    expect(told).toEqual([]);
    const { video, settings } = await storedAudio(harness);
    expect(video).not.toHaveProperty("audioTrack");
    expect(settings).toBeUndefined();
  });
});

describe("the Audio preference", () => {
  it("is the language and name of the Audio track chosen last", async () => {
    const harness = await withAudio();

    await chooseAudio(harness, 2);

    expect((await storedAudio(harness)).settings).toEqual({
      volume: null,
      muted: false,
      ui: "auto",
      fontSizePercent: { 1: null, 2: null },
      audioPreference: { language: "ru", name: "Dub" },
    });
  });

  it("stays as it was when that one has neither (D1)", async () => {
    const harness = await withAudio();
    await chooseAudio(harness, 2);

    await chooseAudio(harness, 4);

    const { video, settings } = await storedAudio(harness);
    expect(video?.audioTrack).toBe(4);
    expect(settings?.audioPreference).toEqual({ language: "ru", name: "Dub" });
  });
});
