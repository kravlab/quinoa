// The part of the PlayerEngine contract about playing and seeking.
import { expect, it } from "vitest";
import { read } from "./observable.ts";
import type {
  PlayerEngineHarness,
  StartHarness,
} from "./player-engine-harness.contract.ts";
import type { Playback } from "./player-engine.ts";

/** How far a reported time may be from the expected one. */
const TOLERANCE_MS = 100;

/** Lets time pass until the Playback meets `condition`, and gives that Playback. */
async function reach(
  harness: PlayerEngineHarness,
  condition: (playback: Playback) => boolean,
): Promise<Playback> {
  for (let waited = 0; waited < 4000; waited += 50) {
    const playback = read(harness.engine.playback);
    if (condition(playback)) return playback;
    await harness.letTimePass(50);
  }
  const last = JSON.stringify(read(harness.engine.playback));
  throw new Error(`The engine never got there; its last Playback is ${last}`);
}

/** Plays the last moments of the opened video and gives the Playback after them. */
async function playToEnd(harness: PlayerEngineHarness): Promise<Playback> {
  const { durationMs } = read(harness.engine.playback);
  const nearEnd = (durationMs ?? 0) - 300;
  harness.engine.seekTo(nearEnd);
  await reach(harness, ({ timeMs }) => timeMs > nearEnd - TOLERANCE_MS);
  harness.engine.play();
  // A browser may report the end before the pause that comes with it.
  return reach(harness, ({ ended, paused }) => ended && paused);
}

/** Adds these tests to the suite; `startOpened` has opened the playable video. */
export function describePlayback(
  start: StartHarness,
  startOpened: StartHarness,
): void {
  it("plays on when the signal fires after the video was opened", async () => {
    const harness = await start();
    const controller = new AbortController();
    await harness.engine.open(harness.playable, controller.signal);

    controller.abort(new Error("too late"));
    harness.engine.play();

    await reach(harness, ({ timeMs }) => timeMs > 200);
  });

  it("does not start playing by itself", async () => {
    const harness = await startOpened();

    await harness.letTimePass(300);

    const playback = read(harness.engine.playback);
    expect(playback).toMatchObject({ timeMs: 0, paused: true });
  });

  it("plays when told to", async () => {
    const harness = await startOpened();

    await harness.engine.play();
    // It has started by the time the promise resolves.
    expect(read(harness.engine.playback).paused).toBe(false);

    const playing = await reach(harness, ({ timeMs }) => timeMs > 200);
    expect(playing).toMatchObject({ paused: false, ended: false });
  });

  it("plays on with another speed, volume and muted", async () => {
    const harness = await startOpened();

    harness.engine.setSpeed(1.5);
    harness.engine.setVolume(0.5);
    harness.engine.setMuted(true);
    harness.engine.play();

    const playing = await reach(harness, ({ timeMs }) => timeMs > 200);
    expect(playing).toMatchObject({ paused: false, error: null });
  });

  it("stops when paused", async () => {
    const harness = await startOpened();
    harness.engine.play();
    await reach(harness, ({ timeMs }) => timeMs > 200);

    harness.engine.pause();

    const { timeMs } = await reach(harness, ({ paused }) => paused);
    await harness.letTimePass(300);
    const later = read(harness.engine.playback);
    expect(later.paused).toBe(true);
    expect(Math.abs(later.timeMs - timeMs)).toBeLessThan(TOLERANCE_MS);
  });

  it("moves to another time while paused, forwards and back", async () => {
    const harness = await startOpened();

    for (const target of [1500, 500]) {
      harness.engine.seekTo(target);

      const moved = await reach(
        harness,
        ({ timeMs }) => Math.abs(timeMs - target) < TOLERANCE_MS,
      );
      expect(moved.paused).toBe(true);
    }
  });

  // A next step counts from it, long before the picture is there.
  it("holds the new time as soon as it is told to move", async () => {
    const { engine } = await startOpened();

    for (const target of [1500, 500]) {
      engine.seekTo(target);

      const { timeMs, paused } = read(engine.playback);
      expect(Math.abs(timeMs - target)).toBeLessThan(TOLERANCE_MS);
      expect(paused).toBe(true);
    }
  });

  it("stops at the end", async () => {
    const harness = await startOpened();

    const atEnd = await playToEnd(harness);

    expect(atEnd.paused).toBe(true);
    expect(Math.abs(atEnd.timeMs - (atEnd.durationMs ?? 0))).toBeLessThan(
      TOLERANCE_MS,
    );
  });

  it("starts again from the beginning when played after the end", async () => {
    const harness = await startOpened();
    await playToEnd(harness);

    harness.engine.play();

    const again = await reach(
      harness,
      ({ ended, paused }) => !ended && !paused,
    );
    expect(again.timeMs).toBeLessThan(1000);
  });

  // A video saved right after such a move opens at the start again (STORE-6).
  it("has ended as soon as a paused video is moved to its duration", async () => {
    const { engine } = await startOpened();
    const { durationMs } = read(engine.playback);

    engine.seekTo(durationMs ?? 0);

    expect(read(engine.playback)).toMatchObject({ ended: true, paused: true });
  });

  it("has not ended any more once moved back from the end", async () => {
    const harness = await startOpened();
    await playToEnd(harness);

    harness.engine.seekTo(1000);
    expect(read(harness.engine.playback).ended).toBe(false);

    const moved = await reach(harness, ({ ended }) => !ended);
    expect(Math.abs(moved.timeMs - 1000)).toBeLessThan(TOLERANCE_MS);
  });
}
