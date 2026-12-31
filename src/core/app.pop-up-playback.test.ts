// What becomes of the open Translation pop-up when the video is played, moved or
// broken, or another one is opened (POP-8, PLAY-24), through the app.
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { clickWord, popUpOf, withWords } from "./testing/clicked-word.ts";
import { playbackOf, playbackSessionOf } from "./testing/open-video.ts";

/** The app with the pop-up open over a video that a click has paused at 2 s. */
async function withPopUp(): Promise<AppHarness> {
  const harness = await withWords();
  harness.app.commands.run({ id: "play.toggle" });
  clickWord(harness, "panic");
  return harness;
}

describe("play.toggle", () => {
  it("closes the pop-up and plays", async () => {
    const harness = await withPopUp();

    harness.app.commands.run({ id: "play.toggle" });

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness).paused).toBe(false);
  });
});

describe("a seek of the user", () => {
  it.each([
    { to: "within the Cue", ms: 2500 },
    { to: "out of the Cue", ms: 3500 },
  ])("closes the pop-up and plays nothing: $to", async ({ ms }) => {
    const harness = await withPopUp();

    harness.app.commands.run({ id: "play.seek-to", args: { ms } });

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness)).toMatchObject({ timeMs: ms, paused: true });
  });

  it.each([
    { call: { id: "play.seek-step", args: { ms: 5000 } }, timeMs: 7000 },
    // Stop counts as one.
    { call: { id: "play.stop" }, timeMs: 0 },
    // Out of the Cue, and within it.
    { call: { id: "cue.next" }, timeMs: 4001 },
    { call: { id: "cue.start-of-current" }, timeMs: 1001 },
  ] as const)("may be $call.id", async ({ call, timeMs }) => {
    const harness = await withPopUp();

    harness.app.commands.run(call);

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness)).toMatchObject({ timeMs, paused: true });
  });
});

describe("playback that no command has started", () => {
  // As a media key does: the engine plays without core.
  it("closes the pop-up and goes on", async () => {
    const harness = await withPopUp();

    await harness.engine.play();

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness).paused).toBe(false);
  });

  // An engine may tell that it has paused only after it has told a time.
  it.each([20, 200])(
    "is not what an engine reports before its pause, %i ms on",
    async (ms) => {
      const harness = await withWords();
      harness.app.commands.run({ id: "play.toggle" });
      const pause = vi.spyOn(harness.engine, "pause").mockReturnValue();
      clickWord(harness, "panic");

      harness.engine.advance(ms);
      pause.mockRestore();
      harness.engine.pause();

      expect(popUpOf(harness)).not.toBeNull();
      expect(playbackOf(harness).paused).toBe(true);
    },
  );
});

// As the media controls of a browser do: they seek the video element itself.
describe("a seek that no command has made (POP-8)", () => {
  it.each([
    { to: "within the Cue", ms: 2500 },
    { to: "out of the Cue", ms: 3500 },
  ])("closes the pop-up and plays nothing: $to", async ({ ms }) => {
    const harness = await withPopUp();

    harness.engine.seekTo(ms);

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness)).toMatchObject({ timeMs: ms, paused: true });
  });

  it("may be small steps that add up to more than 100 ms", async () => {
    const harness = await withPopUp();

    harness.engine.seekTo(2060);
    harness.engine.seekTo(2120);

    expect(popUpOf(harness)).toBeNull();
  });

  // As an engine may, once a seek or a Retry has settled.
  it("is not a time that differs by less than 100 ms", async () => {
    const harness = await withPopUp();
    const before = popUpOf(harness);

    harness.engine.seekTo(2099);

    expect(before).not.toBeNull();
    expect(popUpOf(harness)).toBe(before);
  });
});

describe("a video that has failed since the click (PLAY-24)", () => {
  it("is not played when the pop-up closes, also after a Retry", async () => {
    const harness = await withPopUp();
    harness.engine.fail(new Error("decode"));
    harness.app.commands.run({ id: "play.retry" });
    await settled();
    expect(popUpOf(harness)).not.toBeNull();

    harness.app.commands.run({ id: "pop.close" });

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness)).toMatchObject({ timeMs: 2000, paused: true });
  });

  it("is not played when the pop-up closes before a Retry", async () => {
    const harness = await withPopUp();
    harness.engine.fail(new Error("decode"));
    const play = vi.spyOn(harness.engine, "play");

    harness.app.commands.run({ id: "pop.close" });

    expect(popUpOf(harness)).toBeNull();
    expect(play).not.toHaveBeenCalled();
  });

  it("keeps the pop-up open on play.toggle, which does nothing", async () => {
    const harness = await withPopUp();
    harness.engine.fail(new Error("decode"));

    harness.app.commands.run({ id: "play.toggle" });

    expect(popUpOf(harness)).not.toBeNull();
  });
});

describe("a command that neither plays nor moves the video", () => {
  it.each([
    { id: "play.set-speed", args: { speed: 1.5 } },
    { id: "play.speed-step", args: { steps: 1 } },
    { id: "play.set-volume", args: { volume: 0.5 } },
    { id: "play.volume-step", args: { delta: 0.05 } },
    { id: "play.toggle-mute" },
    { id: "play.toggle-fullscreen" },
    { id: "sub.set-font-size", args: { track: 1, percent: 8 } },
  ] as const)("leaves the pop-up open: $id", async (call) => {
    const harness = await withPopUp();
    const before = popUpOf(harness);

    harness.app.commands.run(call);

    expect(before).not.toBeNull();
    expect(popUpOf(harness)).toBe(before);
  });
});

describe("a change of the time mapping of the track (POP-23)", () => {
  it.each([
    { id: "sub.offset-step", args: { track: 1, ms: 1500 } },
    { id: "sub.set-offset", args: { track: 1, ms: 1500 } },
    { id: "sub.set-frame-rate", args: { track: 1, side: "source", fps: "60" } },
  ] as const)(
    "closes the pop-up and plays on when it moves the Cue away: $id",
    async (call) => {
      const harness = await withPopUp();
      // Alone it changes no time: the correction needs both sides (SUB-28).
      harness.app.commands.run({
        id: "sub.set-frame-rate",
        args: { track: 1, side: "target", fps: "24" },
      });
      expect(popUpOf(harness)).not.toBeNull();

      harness.app.commands.run(call);

      expect(popUpOf(harness)).toBeNull();
      expect(playbackOf(harness)).toMatchObject({
        timeMs: 2000,
        paused: false,
      });
    },
  );

  it("leaves the pop-up open while the Cue is still shown", async () => {
    const harness = await withPopUp();
    const before = popUpOf(harness);

    harness.app.commands.run({
      id: "sub.offset-step",
      args: { track: 1, ms: 100 },
    });

    expect(before).not.toBeNull();
    expect(popUpOf(harness)).toBe(before);
  });
});

describe("opening another video", () => {
  it("closes the pop-up of the one before and plays nothing", async () => {
    const harness = await withPopUp();
    const { engine } = harness;
    const before = playbackSessionOf(harness);
    const play = vi.spyOn(engine, "play");

    await harness.open("Episode 2.mp4");

    expect(read(before.popUp)).toBeNull();
    expect(play).not.toHaveBeenCalled();
    expect(playbackOf(harness).paused).toBe(true);
  });

  it("leaves the pop-up open when the video cannot be opened (OPEN-7)", async () => {
    const harness = await withPopUp();
    const before = popUpOf(harness);
    harness.nextOpen({ reason: "unsupported" });

    await harness.open("Episode 2.mkv");

    expect(before).not.toBeNull();
    expect(popUpOf(harness)).toBe(before);
  });
});
