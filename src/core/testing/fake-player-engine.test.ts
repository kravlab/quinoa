import { describe, expect, it } from "vitest";
import type { AudioTrack } from "../audio/audio-track.ts";
import { read } from "../observable.ts";
import { describePlayerEngineContract } from "../player-engine.contract.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { FakePlayerEngine } from "./fake-player-engine.ts";

/** An Audio track in AAC that can be played, unless told otherwise. */
const audioTrack = (
  number: number,
  told: Partial<AudioTrack> = {},
): AudioTrack => ({
  number,
  language: null,
  name: null,
  codec: "AAC",
  channels: 2,
  isDefault: false,
  playable: true,
  ...told,
});

describePlayerEngineContract("FakePlayerEngine", () => {
  const playable = new FakePickedFile("playable.mp4");
  const unplayable = new FakePickedFile("unplayable.mkv");
  const unreadable = new FakePickedFile("unreadable.mp4");
  const twoAudio = new FakePickedFile("two-audio.mp4");
  const unplayableAudio = new FakePickedFile("ac3-audio.mkv");
  const engine = new FakePlayerEngine((file) => {
    if (file === unplayable) return { reason: "unsupported" };
    if (file === unreadable) return { reason: "unreadable" };
    if (file === twoAudio) {
      const audioTracks = [audioTrack(1), audioTrack(2)];
      return { durationMs: 4000, audioTracks, heardFirst: 2 };
    }
    if (file === unplayableAudio) {
      const audioTracks = [audioTrack(1, { playable: false }), audioTrack(2)];
      return { durationMs: 4000, audioTracks };
    }
    return { durationMs: 2000 };
  });
  const container = {};
  return Promise.resolve({
    engine,
    playable,
    // The size the fake reports unless the test chooses another one.
    playableSize: { width: 1920, height: 1080 },
    unplayable,
    unreadable,
    twoAudio,
    unplayableAudio,
    breakSwitching: () => engine.refuseSwitch(new Error("broken")),
    container,
    surfaceCount: () => (engine.container === container ? 1 : 0),
    letTimePass(ms) {
      engine.advance(ms);
      return Promise.resolve();
    },
    dispose: () => engine.close(),
  });
});

describe("FakePlayerEngine", () => {
  const file = new FakePickedFile("a.mp4");

  it("keeps opening until the test settles it", async () => {
    const engine = new FakePlayerEngine("pending");
    let opened = false;

    const opening = engine
      .open(file, new AbortController().signal)
      .then(() => (opened = true));
    await new Promise((done) => setTimeout(done));
    expect(opened).toBe(false);

    engine.settleOpen({ durationMs: 5000 });
    await opening;
    expect(read(engine.playback).durationMs).toBe(5000);
  });

  it("shows what it was told and that it was closed", () => {
    const engine = new FakePlayerEngine();
    expect(engine).toMatchObject({
      closed: false,
      speed: 1,
      volume: 1,
      muted: false,
    });

    engine.setSpeed(1.5);
    engine.setVolume(0.25);
    engine.setMuted(true);
    engine.close();

    expect(engine).toMatchObject({
      closed: true,
      speed: 1.5,
      volume: 0.25,
      muted: true,
    });
  });

  it("opens with the size of the picture it was told", async () => {
    const pictureSize = { width: 720, height: 576 };
    const engine = new FakePlayerEngine({ durationMs: 5000, pictureSize });

    await engine.open(file, new AbortController().signal);

    expect(read(engine.playback).pictureSize).toEqual(pictureSize);
  });

  it("reports a new size of the picture during playback", async () => {
    const engine = new FakePlayerEngine();
    await engine.open(file, new AbortController().signal);

    engine.resizePicture({ width: 640, height: 480 });

    expect(read(engine.playback).pictureSize).toEqual({
      width: 640,
      height: 480,
    });
  });

  it("rejects with the unexpected cause it was given", async () => {
    const cause = new TypeError("a bug");
    const engine = new FakePlayerEngine({ rejectsWith: cause });

    const opening = engine.open(file, new AbortController().signal);

    await expect(opening).rejects.toBe(cause);
  });

  it("refuses to play once told to, and stays paused", async () => {
    const engine = new FakePlayerEngine();
    const cause = new Error("not allowed");
    engine.refusePlay(cause);

    await expect(engine.play()).rejects.toBe(cause);
    expect(read(engine.playback).paused).toBe(true);
  });

  it("fails during playback: paused, with the cause as the error", async () => {
    const engine = new FakePlayerEngine();
    await engine.open(file, new AbortController().signal);
    await engine.play();
    const cause = new Error("decode");

    engine.fail(cause);

    expect(read(engine.playback)).toMatchObject({
      paused: true,
      error: { cause },
    });
  });

  it("stops a playing video further on once told to, and not a paused one", async () => {
    const engine = new FakePlayerEngine();
    await engine.open(file, new AbortController().signal);
    await engine.play();
    engine.pauseLate(300);

    engine.pause();
    engine.pause();

    expect(read(engine.playback)).toMatchObject({ timeMs: 300, paused: true });
  });

  it("gives up a pending opening when the signal fires", async () => {
    const engine = new FakePlayerEngine("pending");
    const controller = new AbortController();
    const reason = new Error("another file");

    const opening = engine.open(file, controller.signal);
    controller.abort(reason);

    await expect(opening).rejects.toBe(reason);
  });

  /** A fake that has opened a video with two Audio tracks. */
  const openTwoAudio = async () => {
    const audioTracks = [audioTrack(1), audioTrack(2)];
    const engine = new FakePlayerEngine({ durationMs: 5000, audioTracks });
    await engine.open(file, new AbortController().signal);
    return engine;
  };

  it("shows every switch it was asked for", async () => {
    const engine = await openTwoAudio();
    expect(engine.switches).toEqual([]);

    await engine.switchAudioTrack(2);
    await engine.switchAudioTrack(2);

    expect(engine.switches).toEqual([2, 2]);
  });

  it("holds a switch, and the time, until the test settles it", async () => {
    const engine = await openTwoAudio();
    await engine.play();
    engine.advance(1000);
    engine.holdSwitches();
    let ended = false;

    const switching = engine.switchAudioTrack(2).then(() => (ended = true));
    engine.advance(1000);
    await new Promise((done) => setTimeout(done));
    expect(ended).toBe(false);
    expect(read(engine.currentAudioTrack)).toBe(1);
    expect(read(engine.playback).timeMs).toBe(1000);

    engine.settleSwitch();
    await switching;
    expect(read(engine.currentAudioTrack)).toBe(2);
    engine.advance(1000);
    expect(read(engine.playback).timeMs).toBe(2000);
  });

  it("ends a held switch that a newer one or closing overtakes", async () => {
    const engine = await openTwoAudio();
    engine.holdSwitches();

    const first = engine.switchAudioTrack(2);
    const second = engine.switchAudioTrack(1);
    await first;
    engine.close();
    await second;

    expect(read(engine.currentAudioTrack)).toBe(1);
  });

  it("fails a held switch with the cause of the test", async () => {
    const engine = await openTwoAudio();
    const cause = new Error("no copy");
    engine.holdSwitches();

    const switching = engine.switchAudioTrack(2);
    engine.settleSwitch({ rejectsWith: cause });

    await expect(switching).rejects.toBe(cause);
    expect(read(engine.currentAudioTrack)).toBe(1);
  });

  it("refuses every switch once told to, and any after a failure", async () => {
    const engine = await openTwoAudio();
    const cause = new Error("no copy");
    engine.refuseSwitch(cause);

    await expect(engine.switchAudioTrack(2)).rejects.toBe(cause);
    engine.fail(new Error("decode"));

    await expect(engine.switchAudioTrack(2)).rejects.toThrow(
      "Playback has failed.",
    );
  });
});
