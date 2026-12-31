// The commands of the Subtitle tracks, each on its own place of the open
// Playback session (PLAY-14, UI-8, Appendix B); picking a file has its own tests.
import { describe, expect, it } from "vitest";
import type { CommandCall } from "./commands.ts";
import { read } from "./observable.ts";
import type { Encoding } from "./subtitles/encodings.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { playbackSessionOf, withVideo } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";
import { TRACKS } from "./testing/tracks.ts";

/** The app with a video open and both tracks loaded. */
async function withTracks(): Promise<AppHarness> {
  const harness = await withVideo();
  await harness.pickFile(1, srtFile("one.srt"));
  await harness.pickFile(2, srtFile("two.srt"));
  return harness;
}

describe("sub.unload", () => {
  it.each(TRACKS)(
    "leaves the place of Track $track empty and Track $other loaded",
    async ({ track, other }) => {
      const harness = await withTracks();
      const stays = harness.track(other);

      harness.app.commands.run({ id: "sub.unload", args: { track } });

      expect(harness.trackOrNull(track)).toBeNull();
      expect(harness.track(other)).toBe(stays);
    },
  );
});

describe("sub.toggle-visible", () => {
  it.each(TRACKS)(
    "hides Track $track and shows it again, and not Track $other",
    async ({ track, other }) => {
      const harness = await withTracks();
      /** The visibility of `track` and of the other Track, in that order. */
      const visible = () =>
        [track, other].map((n) => read(harness.track(n).visible));
      /** Hides or shows `track` by the command. */
      const toggle = () =>
        harness.app.commands.run({
          id: "sub.toggle-visible",
          args: { track },
        });

      toggle();
      expect(visible()).toEqual([false, true]);
      toggle();
      expect(visible()).toEqual([true, true]);
    },
  );
});

describe("sub.set-font-size", () => {
  it.each(TRACKS)(
    "sets the size of Track $track and not of Track $other",
    async ({ track, other }) => {
      const harness = await withTracks();

      harness.app.commands.run({
        id: "sub.set-font-size",
        args: { track, percent: 7.5 },
      });

      expect(read(harness.track(track).fontSizePercent)).toBe(7.5);
      expect(read(harness.track(other).fontSizePercent)).toBe(5);
    },
  );
});

describe("sub.set-encoding", () => {
  it.each(TRACKS)(
    "reads Track $track again and not Track $other, until Auto",
    async ({ track, other }) => {
      const harness = await withTracks();
      /** The encodings of `track` and of the other Track, in that order. */
      const encodings = () =>
        [track, other].map((n) => read(harness.track(n).encoding));
      /** Chooses the encoding of `track` by the command. */
      const set = (encoding: Encoding | "auto") =>
        harness.app.commands.run({
          id: "sub.set-encoding",
          args: { track, encoding },
        });
      const automatic = { encoding: "UTF-8", chosenBy: "utf-8" };

      set("windows-1252");
      expect(encodings()).toEqual([
        { encoding: "windows-1252", chosenBy: "manual" },
        automatic,
      ]);
      set("auto");
      expect(encodings()).toEqual([automatic, automatic]);
    },
  );
});

describe("sub.set-frame-rate", () => {
  it.each(TRACKS)(
    "picks a frame rate of Track $track and not of Track $other",
    async ({ track, other }) => {
      const harness = await withTracks();

      harness.app.commands.run({
        id: "sub.set-frame-rate",
        args: { track, side: "source", fps: "25" },
      });

      expect(read(harness.track(track).frameRates).source).toBe("25");
      expect(read(harness.track(other).frameRates).source).toBeNull();
    },
  );
});

describe("sub.offset-step", () => {
  it.each(TRACKS)(
    "shifts Track $track by the step and not Track $other",
    async ({ track, other }) => {
      const harness = await withTracks();

      harness.app.commands.run({
        id: "sub.offset-step",
        args: { track, ms: -100 },
      });

      expect(read(harness.track(track).offsetMs)).toBe(-100);
      expect(read(harness.track(other).offsetMs)).toBe(0);
    },
  );
});

describe("sub.set-offset", () => {
  it.each(TRACKS)(
    "sets the offset of Track $track and not of Track $other",
    async ({ track, other }) => {
      const harness = await withTracks();

      harness.app.commands.run({
        id: "sub.set-offset",
        args: { track, ms: 23_250 },
      });

      expect(read(harness.track(track).offsetMs)).toBe(23_250);
      expect(read(harness.track(other).offsetMs)).toBe(0);
    },
  );
});

describe("sub.offset-reset", () => {
  it.each(TRACKS)(
    "takes the offset of Track $track and not of Track $other back to 0",
    async ({ track, other }) => {
      const harness = await withTracks();
      for (const stepped of [track, other]) {
        harness.app.commands.run({
          id: "sub.offset-step",
          args: { track: stepped, ms: 100 },
        });
      }

      harness.app.commands.run({ id: "sub.offset-reset", args: { track } });

      expect(read(harness.track(track).offsetMs)).toBe(0);
      expect(read(harness.track(other).offsetMs)).toBe(100);
    },
  );
});

/** Every request for an Encoding item that the open session makes, and before. */
function encodingRequestsOf(harness: AppHarness): unknown[] {
  const requests: unknown[] = [];
  playbackSessionOf(harness).encodingRequest.subscribe((request) =>
    requests.push(request),
  );
  return requests;
}

/** Runs the command that asks for the Encoding item of a track. */
const openEncoding = (harness: AppHarness, track: TrackNumber) =>
  harness.app.commands.run({ id: "sub.open-encoding", args: { track } });

describe("sub.open-encoding (ERR-12)", () => {
  it.each(TRACKS)(
    "asks for the Encoding item of Track $track, anew each time",
    async ({ track }) => {
      const harness = await withTracks();
      const requests = encodingRequestsOf(harness);

      openEncoding(harness, track);
      openEncoding(harness, track);

      expect(requests).toEqual([null, { track }, { track }]);
    },
  );
});

/** Every command of one track but the one that picks its file. */
const commandsFor = (track: TrackNumber): CommandCall[] => [
  { id: "sub.unload", args: { track } },
  { id: "sub.toggle-visible", args: { track } },
  { id: "sub.set-font-size", args: { track, percent: 8 } },
  { id: "sub.set-encoding", args: { track, encoding: "windows-1252" } },
  { id: "sub.open-encoding", args: { track } },
  { id: "sub.set-frame-rate", args: { track, side: "source", fps: "25" } },
  { id: "sub.offset-step", args: { track, ms: 100 } },
  { id: "sub.set-offset", args: { track, ms: 23_000 } },
  { id: "sub.offset-reset", args: { track } },
];

describe("a command of a Subtitle track", () => {
  it.each(TRACKS)(
    "does nothing for Track $track while no video is open",
    async ({ track }) => {
      const harness = new AppHarness();

      for (const call of commandsFor(track)) harness.app.commands.run(call);
      await settled();

      expect(harness.playbackSession).toBeNull();
      expect(harness.fileAccess.dialogsShown).toBe(0);
      expect(harness.notices).toEqual([]);
      expect(harness.logger.entries).toEqual([]);
    },
  );

  it.each(TRACKS)(
    "does nothing when the place of Track $track has none",
    async ({ track, other }) => {
      const harness = await withVideo();
      await harness.pickFile(other, srtFile("other.srt"));
      const stays = harness.track(other);
      const requests = encodingRequestsOf(harness);

      for (const call of commandsFor(track)) harness.app.commands.run(call);

      expect(requests).toEqual([null]);
      expect(harness.trackOrNull(track)).toBeNull();
      expect(harness.track(other)).toBe(stays);
      expect(harness.notices).toEqual([]);
      expect(harness.logger.entries).toEqual([]);
      await harness.pickFile(track, srtFile("picked.srt"));
      expect(read(harness.track(track).visible)).toBe(true);
      expect(read(harness.track(track).fontSizePercent)).toBe(5);
    },
  );
});
