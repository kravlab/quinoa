// The Translation pop-up: what opens and closes it, and what that does to the
// video (POP-7, POP-8, POP-23), through the app.
import { describe, expect, it, vi } from "vitest";
import type { CommandCall } from "./commands.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import {
  clickWord,
  cues,
  popUpOf,
  withWords,
  wordOnScreen,
} from "./testing/clicked-word.ts";
import { playbackOf } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";

const HIDE_TRACK_1 = { id: "sub.toggle-visible", args: { track: 1 } } as const;
const UNLOAD_TRACK_1 = { id: "sub.unload", args: { track: 1 } } as const;

/** What runs the command of `call` in an app. */
const runs =
  (call: CommandCall) =>
  ({ app }: AppHarness): void =>
    app.commands.run(call);

describe("pop.open", () => {
  it("opens the pop-up for the Word, also with no dictionary (POP-7)", async () => {
    const harness = await withWords();
    expect(popUpOf(harness)).toBeNull();

    const word = clickWord(harness, "panic");

    expect(popUpOf(harness)).toEqual({ word, tabs: [] });
  });

  it("pauses a playing video", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });

    clickWord(harness, "panic");

    expect(playbackOf(harness)).toMatchObject({ timeMs: 2000, paused: true });
  });

  // Here even past the Cue, whose end closes the pop-up otherwise (POP-23).
  it("leaves the video at the time of the click when it stops later", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    harness.engine.pauseLate(1500);

    const word = clickWord(harness, "panic");

    expect(playbackOf(harness)).toMatchObject({ timeMs: 2000, paused: true });
    expect(popUpOf(harness)?.word).toBe(word);
  });

  it("neither pauses nor moves a paused video", async () => {
    const harness = await withWords();
    const pause = vi.spyOn(harness.engine, "pause");
    const seekTo = vi.spyOn(harness.engine, "seekTo");

    clickWord(harness, "panic");

    expect(pause).not.toHaveBeenCalled();
    expect(seekTo).not.toHaveBeenCalled();
  });

  it.each([
    { gone: "its Cue has ended", moveOn: (h) => h.engine.seekTo(3500) },
    { gone: "its track is hidden", moveOn: runs(HIDE_TRACK_1) },
    { gone: "its track is unloaded", moveOn: runs(UNLOAD_TRACK_1) },
  ] satisfies { gone: string; moveOn: (harness: AppHarness) => void }[])(
    "changes nothing for a Word no longer on the screen: $gone",
    async ({ moveOn }) => {
      const harness = await withWords();
      harness.app.commands.run({ id: "play.toggle" });
      const word = wordOnScreen(harness, "panic");
      moveOn(harness);

      harness.app.commands.run({ id: "pop.open", args: { word } });

      expect(popUpOf(harness)).toBeNull();
      expect(playbackOf(harness).paused).toBe(false);
    },
  );
});

describe("pop.open while the pop-up is open", () => {
  it.each([
    { from: "the same track", text: "Don't", track: 1 },
    { from: "the other track", text: "Panik", track: 2 },
  ] as const)(
    "shows a Word of $from, and closing plays on as at the first click",
    async ({ text, track }) => {
      const harness = await withWords();
      harness.app.commands.run({ id: "play.toggle" });
      clickWord(harness, "panic");

      const word = clickWord(harness, text, track);

      expect(popUpOf(harness)?.word).toEqual(word);
      expect(playbackOf(harness).paused).toBe(true);
      harness.app.commands.run({ id: "pop.close" });
      expect(playbackOf(harness).paused).toBe(false);
    },
  );
});

describe("pop.close", () => {
  it("closes the pop-up and plays on when the video was playing (POP-8)", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");

    harness.app.commands.run({ id: "pop.close" });

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness).paused).toBe(false);
  });

  it("leaves a video paused that was paused", async () => {
    const harness = await withWords();
    clickWord(harness, "panic");

    harness.app.commands.run({ id: "pop.close" });

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness).paused).toBe(true);
  });

  it("fails when the browser refuses to play on, and stays closed", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");
    const cause = new Error("not allowed");
    harness.engine.refusePlay(cause);

    harness.app.commands.run({ id: "pop.close" });
    await settled();

    expect(popUpOf(harness)).toBeNull();
    expect(harness.logger.entries).toEqual([
      { code: "app.unexpected-error", params: {}, level: "error", cause },
    ]);
  });

  it("does nothing once the pop-up is closed", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");
    harness.app.commands.run({ id: "pop.close" });
    harness.app.commands.run({ id: "play.toggle" });

    harness.app.commands.run({ id: "pop.close" });

    expect(playbackOf(harness).paused).toBe(true);
  });
});

describe("the Word gone from the screen (POP-23)", () => {
  it.each([
    { gone: "is hidden", act: runs(HIDE_TRACK_1) },
    { gone: "is unloaded", act: runs(UNLOAD_TRACK_1) },
    {
      gone: "is read in another encoding",
      act: runs({
        id: "sub.set-encoding",
        args: { track: 1, encoding: "windows-1252" },
      }),
    },
    {
      gone: "is replaced, also by the same file",
      act: (h: AppHarness) =>
        h.pickFile(1, srtFile("one.srt", cues("Don't panic", "Go home"))),
    },
  ])("closes the pop-up and plays on when its track $gone", async ({ act }) => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");

    await act(harness);

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness).paused).toBe(false);
  });

  it("closes the pop-up when its Cue is no longer active", async () => {
    const harness = await withWords();
    clickWord(harness, "panic");

    harness.engine.seekTo(3500);

    expect(popUpOf(harness)).toBeNull();
    expect(playbackOf(harness).paused).toBe(true);
  });

  it("leaves the pop-up open when only the other track is hidden", async () => {
    const harness = await withWords();
    clickWord(harness, "Panik", 2);

    harness.app.commands.run(HIDE_TRACK_1);

    expect(popUpOf(harness)).not.toBeNull();
  });

  it("no longer follows the track of the Word opened before", async () => {
    const harness = await withWords();
    clickWord(harness, "panic");
    clickWord(harness, "Panik", 2);

    harness.app.commands.run(HIDE_TRACK_1);

    expect(popUpOf(harness)).not.toBeNull();
  });

  it("no longer follows a Word whose pop-up was closed", async () => {
    const harness = await withWords();
    clickWord(harness, "panic");
    harness.app.commands.run({ id: "pop.close" });
    clickWord(harness, "Panik", 2);

    harness.app.commands.run(HIDE_TRACK_1);

    expect(popUpOf(harness)).not.toBeNull();
  });

  it("reports a browser that refuses to play on", async () => {
    const harness = await withWords();
    harness.app.commands.run({ id: "play.toggle" });
    clickWord(harness, "panic");
    const cause = new Error("not allowed");
    harness.engine.refusePlay(cause);

    harness.app.commands.run(HIDE_TRACK_1);
    await settled();

    expect(harness.logger.entries).toEqual([
      { code: "app.unexpected-error", params: {}, level: "error", cause },
    ]);
  });
});
