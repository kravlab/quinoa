// The subtitle timing test of QA-28: the real <video> engine plays the timecode
// clip with an SRT file of its name, wired as the app wires them, and the Active
// Cues are held against the video time of the engine's reports.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createApp } from "../core/app.ts";
import { read } from "../core/observable.ts";
import { FakeAppInstaller } from "../core/testing/fake-app-installer.ts";
import { FakeAppStorage } from "../core/testing/fake-app-storage.ts";
import { FakeAppUpdates } from "../core/testing/fake-app-updates.ts";
import { FakeClock } from "../core/testing/fake-clock.ts";
import { FakeConversionDecoder } from "../core/testing/fake-conversion-decoder.ts";
import { FakeDictionaryStore } from "../core/testing/fake-dictionary-store.ts";
import { FakeFullscreen } from "../core/testing/fake-fullscreen.ts";
import { FakeIdGenerator } from "../core/testing/fake-id-generator.ts";
import { FakeOtherTabs } from "../core/testing/fake-other-tabs.ts";
import { FakeReloadMemory } from "../core/testing/fake-reload-memory.ts";
import { FakeStorageQuota } from "../core/testing/fake-storage-quota.ts";
import { RecordingLogger } from "../core/testing/recording-logger.ts";
import { srtText } from "../core/testing/srt-text.ts";
import { createCharsetDetector } from "./charset-detector.ts";
import { LocalFile } from "./local-file.ts";
import { createHasher } from "./subtle-hasher.ts";
import { videoFixture } from "./testing/video-files.ts";
import { reach, startEngine } from "./testing/video-harness.ts";
import { createTextDecoding } from "./text-decoding.ts";

/**
 * The Cues for the clip of 5 s: text, start and end in ms. They overlap, touch,
 * nest and leave gaps; what is on the screen changes no sooner than after 400 ms,
 * which at double speed is still a dozen frames.
 */
const CUES = [
  ["first", 400, 1600],
  ["second", 1200, 2000],
  ["third", 2000, 2400],
  ["fourth", 2800, 4400],
  ["fifth", 3200, 3800],
] as const;

const SRT = srtText(
  CUES.map(([text, startMs, endMs]) => ({ startMs, endMs, text })),
);

/** What SUB-25 makes active at `timeMs`, read off the list itself. */
const expectedAt = (timeMs: number): string[] =>
  CUES.filter(([, start, end]) => start <= timeMs && timeMs < end).map(
    ([text]) => text,
  );

/** A report of the engine, with what Track 1 held as active at it. */
interface Seen {
  readonly timeMs: number;
  readonly paused: boolean;
  readonly texts: string[];
}

/** What `reports` would hold if Track 1 were right at every one of them. */
const rightAt = (reports: readonly Seen[]) =>
  reports.map((report) => ({ ...report, texts: expectedAt(report.timeMs) }));

/** The app with the clip and its SRT file open, on an engine shown in the page. */
async function openClip() {
  const { engine, container } = startEngine();
  const files = [
    await videoFixture("timecode.mp4"),
    new LocalFile(new File([SRT], "timecode.srt")),
  ];
  const logger = new RecordingLogger();
  const app = createApp({
    fileAccess: {
      pick: () => Promise.resolve(files),
      pickOne: () => Promise.resolve(null),
    },
    createEngine: () => engine,
    conversionDecoder: new FakeConversionDecoder(),
    textDecoding: createTextDecoding(),
    charsetDetector: createCharsetDetector(),
    translationSourceTypes: [],
    dictionaryStore: new FakeDictionaryStore(),
    storageQuota: new FakeStorageQuota(),
    fullscreen: new FakeFullscreen(),
    appInstaller: new FakeAppInstaller(),
    appUpdates: new FakeAppUpdates(),
    storage: new FakeAppStorage(),
    otherTabs: new FakeOtherTabs(),
    hasher: createHasher(),
    clock: new FakeClock(),
    idGenerator: new FakeIdGenerator(),
    logger,
    buildVersion: "0123abc",
    reloadPage: () => {},
    reloadMemory: new FakeReloadMemory(),
  });
  // Chrome lets a page play sound only after a user gesture, and a test has none.
  app.commands.run({ id: "play.toggle-mute" });
  app.commands.run({ id: "app.open-file" });
  const session = await vi.waitUntil(() => read(app.player.playbackSession));
  session.showIn(container);
  const track = await vi.waitUntil(() => read(session.tracks[1]));

  /**
   * Collects every report of the engine, the present one first. It subscribes
   * after the app has, so Track 1 has taken in each report by then.
   */
  const record = () => {
    const reports: Seen[] = [];
    onTestFinished(
      engine.playback.subscribe(({ timeMs, paused }) => {
        const texts = read(track.activeCues).map(({ runs }) =>
          runs.map(({ text }) => text).join(""),
        );
        reports.push({ timeMs, paused, texts });
      }),
    );
    return reports;
  };
  return { app, engine, logger, record };
}

describe("the Active Cues over the real <video> engine (QA-28)", () => {
  it("follow the video time at every report during playback", async () => {
    const { app, engine, logger, record } = await openClip();
    const reports = record();

    app.commands.run({ id: "play.set-speed", args: { speed: 2 } });
    app.commands.run({ id: "play.toggle" });
    await reach(engine, ({ ended }) => ended);

    expect(reports).toEqual(rightAt(reports));
    // Every Cue was seen to begin and to end while the video played.
    const seen = reports
      .filter(({ paused }) => !paused)
      .map(({ texts }) => texts.join(" "));
    expect(seen.filter((texts, at) => texts !== seen[at - 1])).toEqual([
      "",
      "first",
      "first second",
      "second",
      "third",
      "",
      "fourth",
      "fourth fifth",
      "fourth",
      "",
    ]);
    // Nothing but what every start logs (BUILD-23).
    expect(logger.entries).toEqual([
      {
        code: "build.version",
        level: "log-only",
        params: { version: "0123abc" },
      },
    ]);
  });

  it("are right after seeks while paused, to the start and the end of a Cue too", async () => {
    const { app, record } = await openClip();
    const reports = record();

    for (const [ms, texts] of [
      // Forward, then back.
      [3500, ["fourth", "fifth"]],
      [800, ["first"]],
      // Exactly to a start, then to an end.
      [2800, ["fourth"]],
      [4400, []],
      // Where one Cue overlaps another and where it gives way to the next.
      [1200, ["first", "second"]],
      [1600, ["second"]],
      [2000, ["third"]],
    ] as const) {
      reports.length = 0;
      app.commands.run({ id: "play.seek-to", args: { ms } });
      // The engine reports the seek at once, and again when it is done.
      await vi.waitUntil(() => reports.length >= 2);

      expect(reports).toEqual(rightAt(reports));
      expect(reports.at(-1)).toEqual({ timeMs: ms, paused: true, texts });
    }
  });
});
