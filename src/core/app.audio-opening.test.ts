// The Audio track that a video opens with, through the app. The rules themselves
// are in audio/audio-choice.test.ts.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { APP_SETTINGS_KEY, type AppSettings } from "./records.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import {
  AUDIO_TRACKS,
  audioTrack,
  chooseAudio,
  currentAudioOf,
  openWithAudio,
  storedAudio,
  withAudio,
} from "./testing/audio-tracks.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import { playbackOf, playbackSessionOf } from "./testing/open-video.ts";
import {
  nextVisit,
  recordOf,
  storedSettings,
  visitWith,
} from "./testing/stored-video.ts";

/** A video with two Audio tracks without a language, the first of them heard first. */
const TWO = {
  durationMs: 10_000,
  audioTracks: [audioTrack(1), audioTrack(2)],
};

describe("a video with several Audio tracks", () => {
  it("opens with the one remembered for it", async () => {
    const harness = await visitWith(
      recordOf("Episode 1.mp4", { audioTrack: 2 }),
    );
    harness.nextOpen(TWO);

    await harness.open("Episode 1.mp4");

    const session = playbackSessionOf(harness);
    expect(read(session.audioTracks)).toEqual(TWO.audioTracks);
    expect(read(session.currentAudioTrack)).toBe(2);
    expect(harness.engine.switches).toEqual([2]);
  });

  it("is not switched to the one that is heard already", async () => {
    const harness = new AppHarness();
    harness.nextOpen(TWO);

    await harness.open("Episode 1.mp4");

    expect(currentAudioOf(harness)).toBe(1);
    expect(harness.engine.switches).toEqual([]);
  });

  it.each([
    ["cannot be played now", 3],
    ["is not there now", 9],
  ])(
    "keeps the remembered one that %s in the Video state",
    async (_, remembered) => {
      const harness = await visitWith(
        recordOf("Episode 1.mp4", { audioTrack: remembered }),
      );

      await openWithAudio(harness);
      harness.app.pageHidden();
      await settled();

      expect(currentAudioOf(harness)).toBe(1);
      const { video } = await storedAudio(harness);
      expect(video?.audioTrack).toBe(remembered);
    },
  );

  it("opens with the one of the Audio preference on a later visit", async () => {
    const first = await withAudio();
    await chooseAudio(first, 2);
    const second = await nextVisit(first);
    second.nextOpen({
      durationMs: 5000,
      audioTracks: [
        audioTrack(1, { language: "ru", isDefault: true }),
        audioTrack(2, { language: "en" }),
        audioTrack(3, { language: "ru", name: "Dub" }),
      ],
    });

    await second.open("Episode 2.mp4");

    expect(currentAudioOf(second)).toBe(3);
  });

  it("does not remember one that the user has not chosen", async () => {
    const harness = await withAudio([
      audioTrack(1, { language: "en" }),
      audioTrack(2, { language: "ru", isDefault: true }),
    ]);

    harness.app.pageHidden();
    await settled();

    expect(currentAudioOf(harness)).toBe(2);
    expect(await storedAudio(harness)).toEqual({
      video: { speed: 1, positionMs: 0, tracks: { 1: null, 2: null } },
      settings: undefined,
    });
  });
});

describe("records that an earlier build left without the new fields", () => {
  it("open a video by the other rules, and take its choice", async () => {
    const stored = { speed: 1.5, positionMs: 4000 } as const;
    const harness = await visitWith(recordOf("Episode 1.mp4", stored));

    await openWithAudio(harness, [
      audioTrack(1),
      audioTrack(2, { isDefault: true }),
      audioTrack(3),
    ]);

    expect(currentAudioOf(harness)).toBe(2);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000 });
    expect(harness.engine.speed).toBe(1.5);

    await chooseAudio(harness, 3);

    expect((await storedAudio(harness)).video).toEqual({
      ...stored,
      tracks: { 1: null, 2: null },
      audioTrack: 3,
    });
  });

  it("keep the App settings when a choice adds the preference", async () => {
    const stored: AppSettings = {
      volume: 0.4,
      muted: false,
      ui: "auto",
      fontSizePercent: { 1: 7, 2: null },
    };
    const storage = new FakeAppStorage();
    const { appSettings, close } = await storage.open();
    await appSettings.put({
      ...recordOf("Episode 1.mp4"),
      key: APP_SETTINGS_KEY,
      content: stored,
    });
    close();
    const harness = new AppHarness({ storage });
    await settled();

    await openWithAudio(harness, [
      audioTrack(1, { language: "en" }),
      audioTrack(2, { language: "ru", isDefault: true }),
    ]);

    expect(currentAudioOf(harness)).toBe(2);

    await chooseAudio(harness, 1);

    expect((await storedSettings(harness))?.content).toEqual({
      ...stored,
      audioPreference: { language: "en", name: null },
    });
  });
});

describe("a video opened while it is open already", () => {
  it("opens with the one chosen while the new engine switched", async () => {
    const harness = await withAudio();
    await chooseAudio(harness, 2);
    harness.nextOpen("pending");
    await harness.open("Episode 1.mp4");
    const next = harness.engine;
    next.holdSwitches();
    next.settleOpen({ durationMs: 10_000, audioTracks: AUDIO_TRACKS });
    await settled();
    expect(next.switches).toEqual([2]);

    await chooseAudio(harness, 4);
    next.settleSwitch();
    await settled();
    expect(next.switches).toEqual([2, 4]);
    next.settleSwitch();
    await settled();

    expect(harness.engines[0].closed).toBe(true);
    expect(currentAudioOf(harness)).toBe(4);
    expect((await storedAudio(harness)).video?.audioTrack).toBe(4);
  });

  it("forgets a failed switch to one that is not wanted any more", async () => {
    const harness = await withAudio();
    await chooseAudio(harness, 2);
    harness.nextOpen("pending");
    await harness.open("Episode 1.mp4");
    const next = harness.engine;
    next.holdSwitches();
    next.settleOpen({ durationMs: 10_000, audioTracks: AUDIO_TRACKS });
    await settled();

    // The one that the new engine plays by itself.
    await chooseAudio(harness, 1);
    next.settleSwitch({ rejectsWith: new Error("no copy") });
    await settled();

    expect(harness.engines[0].closed).toBe(true);
    expect(currentAudioOf(harness)).toBe(1);
    expect(harness.logger.entries).toEqual([]);
  });
});

/** The app opening a video whose switch to its remembered Audio track goes on. */
async function withHeldSwitch(): Promise<AppHarness> {
  const harness = await visitWith(
    recordOf("Episode 1.mp4", { audioTrack: 2, positionMs: 4000 }),
  );
  harness.nextOpen("pending");
  await harness.open("Episode 1.mp4");
  harness.engine.holdSwitches();
  harness.engine.settleOpen(TWO);
  await settled();
  return harness;
}

describe("the switch to the Audio track that a video opens with", () => {
  it("ends before anyone sees the session (OPEN-10)", async () => {
    const harness = await withHeldSwitch();
    expect(harness.engine.switches).toEqual([2]);
    expect(harness.playbackSession).toBeNull();

    harness.engine.settleSwitch();
    await settled();

    expect(read(playbackSessionOf(harness).currentAudioTrack)).toBe(2);
    expect(playbackOf(harness)).toMatchObject({ timeMs: 4000, paused: true });
  });

  it("is given up by a newer pick also when it hangs (ARCH-23)", async () => {
    const harness = await withHeldSwitch();
    const given = harness.engine;

    await harness.open("Episode 2.mp4");
    given.settleSwitch();
    await settled();

    expect(given.closed).toBe(true);
    expect(harness.playbackSession?.fileName).toBe("Episode 2.mp4");
    expect(harness.logger.entries).toEqual([]);
  });

  it("is given up at once by a pick without a video", async () => {
    const harness = await withHeldSwitch();

    await harness.open("notes.txt");

    expect(harness.engine.closed).toBe(true);
    expect(harness.playbackSession).toBeNull();
  });

  it("lets the video open with what is heard when it fails, and is logged", async () => {
    const harness = await withHeldSwitch();
    const cause = new Error("no copy");

    harness.engine.settleSwitch({ rejectsWith: cause });
    await settled();

    expect(read(playbackSessionOf(harness).currentAudioTrack)).toBe(1);
    expect(harness.engine.switches).toEqual([2]);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      {
        code: "play.audio-track-failed",
        params: { number: 2, language: null, name: null },
        level: "error",
        cause,
      },
    ]);
  });
});
