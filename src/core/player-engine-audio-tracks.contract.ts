// The part of the PlayerEngine contract about the Audio tracks of a video.
import { expect, it } from "vitest";
import type { PickedFile } from "./file-access.ts";
import { read } from "./observable.ts";
import {
  playToEnd,
  reach,
  ROUNDING_MS,
  TOLERANCE_MS,
  type PlayerEngineHarness,
  type StartHarness,
} from "./player-engine-harness.contract.ts";
import type { Playback } from "./player-engine.ts";

/** Adds these tests to the suite. */
export function describeAudioTracks(start: StartHarness): void {
  /** A harness whose engine has opened the video that `pick` takes from it. */
  const startWith = async (
    pick: (harness: PlayerEngineHarness) => PickedFile,
  ) => {
    const harness = await start();
    await harness.engine.open(pick(harness), new AbortController().signal);
    return harness;
  };

  it("knows no Audio tracks before it has opened", async () => {
    const { engine } = await start();

    expect(engine.audioTracks()).toEqual([]);
    expect(read(engine.currentAudioTrack)).toBeNull();
  });

  it("lists the Audio tracks and tells which one is heard", async () => {
    const { engine } = await startWith(({ twoAudio }) => twoAudio);

    expect(engine.audioTracks()).toMatchObject([
      { number: 1, playable: true },
      { number: 2, playable: true },
    ]);
    expect(read(engine.currentAudioTrack)).toBe(2);
  });

  it("lists also an Audio track that it cannot play", async () => {
    const { engine } = await startWith(
      ({ unplayableAudio }) => unplayableAudio,
    );

    expect(engine.audioTracks()).toMatchObject([
      { number: 1, playable: false },
      { number: 2, playable: true },
    ]);
    expect(read(engine.currentAudioTrack)).toBe(2);
  });

  it("lets another Audio track be heard while paused", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;
    engine.seekTo(1500);
    const before = read(engine.playback);

    const switching = engine.switchAudioTrack(1);
    expect(read(engine.currentAudioTrack)).toBe(2);
    await switching;

    expect(read(engine.currentAudioTrack)).toBe(1);
    const { timeMs, ...rest } = read(engine.playback);
    expect(Math.abs(timeMs - 1500)).toBeLessThan(TOLERANCE_MS);
    expect({ timeMs: before.timeMs, ...rest }).toEqual(before);
    await harness.letTimePass(300);
    expect(read(engine.playback)).toMatchObject({ timeMs, paused: true });
  });

  it("plays on from the same position with another Audio track", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;
    await engine.play();
    await reach(harness, ({ timeMs }) => timeMs > 500);

    await engine.switchAudioTrack(1);

    expect(read(engine.currentAudioTrack)).toBe(1);
    const { timeMs, paused } = read(engine.playback);
    expect(paused).toBe(false);
    expect(timeMs).toBeGreaterThan(500);
    await reach(harness, (playback) => playback.timeMs > timeMs + 200);
  });

  // Subtitles and the time slider would jump.
  it("reports no other state until the Audio track is in place", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;
    await engine.play();
    await reach(harness, ({ timeMs }) => timeMs > 500);

    const switching = engine.switchAudioTrack(1);
    const held = read(engine.playback);
    const reported: Playback[] = [];
    engine.playback.subscribe((playback) => {
      if (read(engine.currentAudioTrack) === 2) reported.push(playback);
    });
    await switching;

    expect(held.timeMs).toBeGreaterThan(500);
    expect(held.paused).toBe(false);
    for (const playback of reported) expect(playback).toEqual(held);
    const { timeMs } = read(engine.playback);
    expect(timeMs).toBeGreaterThan(held.timeMs - ROUNDING_MS);
  });

  it("moves at once during a switch, and is there at its end", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;

    const switching = engine.switchAudioTrack(1);
    engine.seekTo(1000);
    engine.seekTo(2500);
    expect(read(engine.playback).timeMs).toBe(2500);
    await switching;

    const { timeMs, paused } = read(engine.playback);
    expect(Math.abs(timeMs - 2500)).toBeLessThan(TOLERANCE_MS);
    expect(paused).toBe(true);
  });

  it("pauses at once during a switch, and stays paused after it", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;
    await engine.play();

    const switching = engine.switchAudioTrack(1);
    engine.pause();
    const { timeMs, paused } = read(engine.playback);
    expect(paused).toBe(true);
    await switching;
    await harness.letTimePass(300);

    const later = read(engine.playback);
    expect(later.paused).toBe(true);
    expect(Math.abs(later.timeMs - timeMs)).toBeLessThan(TOLERANCE_MS);
  });

  it("plays after a switch when told to during it", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;

    const switching = engine.switchAudioTrack(1);
    const playing = engine.play();
    expect(read(engine.playback).paused).toBe(false);
    await Promise.all([switching, playing]);

    expect(read(engine.currentAudioTrack)).toBe(1);
    await reach(harness, ({ timeMs }) => timeMs > 200);
  });

  it("lets a pause end what is still to start playing during a switch", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;

    const switching = engine.switchAudioTrack(1);
    const playing = engine.play();
    engine.pause();

    await expect(playing).resolves.toBeUndefined();
    await switching;
    expect(read(engine.playback).paused).toBe(true);
  });

  it("stays at the end after a switch", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;
    const atEnd = await playToEnd(harness);

    await engine.switchAudioTrack(1);

    expect(read(engine.playback)).toEqual(atEnd);
  });

  it("starts again from the beginning when played after the end during a switch", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;
    await playToEnd(harness);

    const switching = engine.switchAudioTrack(1);
    void engine.play();
    expect(read(engine.playback)).toMatchObject({ timeMs: 0, ended: false });
    await switching;

    const { timeMs, paused } = read(engine.playback);
    expect(timeMs).toBeLessThan(1000);
    expect(paused).toBe(false);
  });

  it("lets the last of several switches win", async () => {
    const { engine } = await startWith(({ twoAudio }) => twoAudio);
    const heard: (number | null)[] = [];
    engine.currentAudioTrack.subscribe((number) => heard.push(number));

    await Promise.all([engine.switchAudioTrack(1), engine.switchAudioTrack(2)]);
    // Back to the one heard already, so that the first call changed nothing.
    expect(heard).toEqual([2]);

    await Promise.all([
      engine.switchAudioTrack(1),
      engine.switchAudioTrack(2),
      engine.switchAudioTrack(1),
    ]);
    expect(heard).toEqual([2, 1]);
  });

  it("keeps the position through several switches", async () => {
    const { engine } = await startWith(({ twoAudio }) => twoAudio);
    engine.seekTo(1500);

    void engine.switchAudioTrack(1);
    void engine.switchAudioTrack(2);
    await engine.switchAudioTrack(1);

    const { timeMs } = read(engine.playback);
    expect(Math.abs(timeMs - 1500)).toBeLessThan(TOLERANCE_MS);
  });

  it("does nothing for the Audio track that is heard already", async () => {
    const { engine } = await startWith(({ twoAudio }) => twoAudio);
    const reported: Playback[] = [];
    engine.playback.subscribe((playback) => reported.push(playback));

    await engine.switchAudioTrack(2);

    expect(read(engine.currentAudioTrack)).toBe(2);
    // The one that `subscribe` makes by itself.
    expect(reported).toHaveLength(1);
  });

  it.each([
    ["it cannot play", 1],
    ["the video does not have", 3],
  ])("refuses to switch to an Audio track that %s", async (_, number) => {
    const { engine } = await startWith(
      ({ unplayableAudio }) => unplayableAudio,
    );
    const before = read(engine.playback);

    const switching = engine.switchAudioTrack(number);

    await expect(switching).rejects.toThrow(
      new RangeError(`The Audio track ${number} cannot be played.`),
    );
    expect(read(engine.currentAudioTrack)).toBe(2);
    expect(read(engine.playback)).toEqual(before);
  });

  it("goes on with the Audio track heard before when a switch fails", async () => {
    const harness = await startWith(({ twoAudio }) => twoAudio);
    const { engine } = harness;
    await engine.play();
    await reach(harness, ({ timeMs }) => timeMs > 500);
    harness.breakSwitching();
    const errors = new Set<unknown>();
    engine.playback.subscribe(({ error }) => errors.add(error));

    await expect(engine.switchAudioTrack(1)).rejects.toBeInstanceOf(Error);

    expect(read(engine.currentAudioTrack)).toBe(2);
    const { timeMs, paused } = read(engine.playback);
    expect(paused).toBe(false);
    expect(timeMs).toBeGreaterThan(500);
    expect([...errors]).toEqual([null]);
    await reach(harness, (playback) => playback.timeMs > timeMs + 200);
  });

  it("leaves nothing of a switch when it is closed", async () => {
    const { engine } = await startWith(({ twoAudio }) => twoAudio);

    const switching = engine.switchAudioTrack(1);
    const playing = engine.play();
    engine.close();
    const closed = read(engine.playback);

    expect(closed.paused).toBe(true);
    await expect(playing).resolves.toBeUndefined();
    await expect(switching).resolves.toBeUndefined();
    expect(read(engine.currentAudioTrack)).toBe(2);
    expect(read(engine.playback)).toEqual(closed);
  });

  it("does not switch any more once closed", async () => {
    const { engine } = await startWith(({ twoAudio }) => twoAudio);
    engine.close();

    await expect(engine.switchAudioTrack(1)).resolves.toBeUndefined();

    expect(read(engine.currentAudioTrack)).toBe(2);
  });
}
