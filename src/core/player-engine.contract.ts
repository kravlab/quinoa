// What every PlayerEngine must do (QA-2). The same suite checks the `<video>`
// engine in Chrome and the fake the unit tests use, so that the fake cannot drift
// from the real thing.
//
// A real engine is never exact, so times are compared with a tolerance. How often
// it reports the time is not in the contract: that belongs to each engine
// (PLAY-18).
import { describe, expect, it, onTestFinished } from "vitest";
import type { PickedFile } from "./file-access.ts";
import { read } from "./observable.ts";
import {
  VideoOpenError,
  type EngineContainer,
  type Playback,
  type PlayerEngine,
} from "./player-engine.ts";

/** An engine that has opened nothing yet, with what the contract needs. */
export interface PlayerEngineHarness {
  readonly engine: PlayerEngine;
  /** A video at least 2 s long. */
  readonly playable: PickedFile;
  /** A file that can be read but is no video the engine can play. */
  readonly unplayable: PickedFile;
  /** A video whose bytes can no longer be read. */
  readonly unreadable: PickedFile;
  readonly container: EngineContainer;
  /** How many surfaces of the engine are in `container`. */
  surfaceCount(): number;
  /** Really waits, or moves the time of a fake on. */
  letTimePass(ms: number): Promise<void>;
  /** Frees what the harness and its engine hold; called after every test. */
  dispose(): void | Promise<void>;
}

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

/** Runs the contract against one implementation; `setup` is called per test. */
export function describePlayerEngineContract(
  name: string,
  setup: () => Promise<PlayerEngineHarness>,
): void {
  /** A harness that is disposed of when the test ends. */
  const start = async () => {
    const harness = await setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

  /** A harness whose engine has opened the playable video. */
  const startOpened = async () => {
    const harness = await start();
    await harness.engine.open(harness.playable, new AbortController().signal);
    return harness;
  };

  describe(`${name} as PlayerEngine`, () => {
    it("opens a video paused at 0 with its duration", async () => {
      const { engine } = await startOpened();

      const { durationMs, ...rest } = read(engine.playback);
      expect(durationMs).toBeGreaterThanOrEqual(2000);
      expect(rest).toEqual({
        timeMs: 0,
        paused: true,
        ended: false,
        error: null,
      });
    });

    it("tells that it cannot play a file", async () => {
      const { engine, unplayable } = await start();

      const opening = engine.open(unplayable, new AbortController().signal);

      const error: unknown = await opening.catch((cause: unknown) => cause);
      expect(error).toBeInstanceOf(VideoOpenError);
      expect(error).toMatchObject({ reason: "unsupported" });
    });

    it("tells that it cannot read a file", async () => {
      const { engine, unreadable } = await start();

      const opening = engine.open(unreadable, new AbortController().signal);

      const error: unknown = await opening.catch((cause: unknown) => cause);
      expect(error).toBeInstanceOf(VideoOpenError);
      expect(error).toMatchObject({ reason: "unreadable" });
    });

    it("does not open with a signal that has already fired", async () => {
      const { engine, playable } = await start();
      const controller = new AbortController();
      const reason = { because: "another file" };
      controller.abort(reason);

      const opening = engine.open(playable, controller.signal);

      await expect(opening).rejects.toBe(reason);
    });

    it("gives up opening when the signal fires", async () => {
      const { engine, playable } = await start();
      const controller = new AbortController();
      const reason = { because: "another file" };

      const opening = engine.open(playable, controller.signal);
      controller.abort(reason);

      await expect(opening).rejects.toBe(reason);
    });

    it("plays on when the signal fires after the video was opened", async () => {
      const harness = await start();
      const controller = new AbortController();
      await harness.engine.open(harness.playable, controller.signal);

      controller.abort(new Error("too late"));
      harness.engine.play();

      await reach(harness, ({ timeMs }) => timeMs > 200);
    });

    it("expects to play a playable file", async () => {
      const { engine, playable } = await start();

      expect(engine.canPlay(playable)).toBe(true);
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

    it("has not ended any more once moved back from the end", async () => {
      const harness = await startOpened();
      await playToEnd(harness);

      harness.engine.seekTo(1000);
      expect(read(harness.engine.playback).ended).toBe(false);

      const moved = await reach(harness, ({ ended }) => !ended);
      expect(Math.abs(moved.timeMs - 1000)).toBeLessThan(TOLERANCE_MS);
    });

    it("lists no embedded text tracks for a video without them", async () => {
      const { engine } = await startOpened();

      // The playable file has none; the `<video>` engine never lists any (ARCH-9).
      expect(engine.embeddedTextTracks()).toEqual([]);
    });

    it("keeps one surface in the container it is shown in", async () => {
      const harness = await startOpened();
      expect(harness.surfaceCount()).toBe(0);

      harness.engine.showIn(harness.container);
      harness.engine.showIn(harness.container);

      expect(harness.surfaceCount()).toBe(1);
    });

    it("removes its surface when closed, and may be closed again", async () => {
      const harness = await startOpened();
      harness.engine.showIn(harness.container);

      harness.engine.close();
      harness.engine.close();

      expect(harness.surfaceCount()).toBe(0);
    });

    it("has nothing to play once closed", async () => {
      const { engine } = await startOpened();
      engine.close();

      await expect(engine.play()).resolves.toBeUndefined();
      expect(read(engine.playback).paused).toBe(true);
    });
  });
}
