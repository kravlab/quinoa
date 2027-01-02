// The part of the PlayerEngine contract about opening a video, its surface and
// closing the engine.
import { expect, it } from "vitest";
import { read } from "./observable.ts";
import type {
  OneTrackHarness,
  StartHarness,
} from "./player-engine-harness.contract.ts";
import { VideoOpenError } from "./player-engine.ts";

/** Adds these tests to the suite; `startOpened` has opened the playable video. */
export function describeOpening(
  start: StartHarness<OneTrackHarness>,
  startOpened: StartHarness<OneTrackHarness>,
): void {
  it("reports the size of no picture before it has opened", async () => {
    const { engine } = await start();

    expect(read(engine.playback).pictureSize).toBeNull();
  });

  it("opens a video paused at 0 with its duration", async () => {
    const { engine, playableSize } = await startOpened();

    const { durationMs, ...rest } = read(engine.playback);
    expect(durationMs).toBeGreaterThanOrEqual(2000);
    expect(rest).toEqual({
      timeMs: 0,
      paused: true,
      ended: false,
      error: null,
      pictureSize: playableSize,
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

  it("tells that a file needs the decoder that is absent", async ({ skip }) => {
    const { engine, needsDecoder } = await start();
    if (!needsDecoder) return skip();

    const opening = engine.open(needsDecoder, new AbortController().signal);

    const error: unknown = await opening.catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(VideoOpenError);
    expect(error).toMatchObject({ reason: "needs-decoder" });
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

  it("expects to play a playable file", async () => {
    const { engine, playable } = await start();

    expect(engine.canPlay(playable)).toBe(true);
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
}
