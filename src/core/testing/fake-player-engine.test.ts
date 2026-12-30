import { describe, expect, it } from "vitest";
import { read } from "../observable.ts";
import { describePlayerEngineContract } from "../player-engine.contract.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { FakePlayerEngine } from "./fake-player-engine.ts";

describePlayerEngineContract("FakePlayerEngine", () => {
  const playable = new FakePickedFile("playable.mp4");
  const unplayable = new FakePickedFile("unplayable.mkv");
  const unreadable = new FakePickedFile("unreadable.mp4");
  const engine = new FakePlayerEngine((file) => {
    if (file === unplayable) return { reason: "unsupported" };
    if (file === unreadable) return { reason: "unreadable" };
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
});
