// The App settings (STORE-2): what the app remembers from one visit to the next,
// through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import {
  APP_SETTINGS_KEY,
  type AppSettings,
  type LiveRecord,
} from "./records.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { srtFile } from "./testing/srt-file.ts";
import { TRACKS } from "./testing/tracks.ts";

/** One press of a volume key. */
const STEP_DOWN = { id: "play.volume-step", args: { delta: -0.05 } } as const;
const STEP_UP = { id: "play.volume-step", args: { delta: 0.05 } } as const;

/** One more visit of the same user: the app started anew on what is stored. */
async function nextVisit({
  storage,
  clock,
  idGenerator,
}: AppHarness): Promise<AppHarness> {
  const harness = new AppHarness({ storage, clock, idGenerator });
  await settled();
  return harness;
}

/** The app once it has read the App settings, of which there are none yet. */
async function firstVisit(): Promise<AppHarness> {
  const harness = new AppHarness();
  await settled();
  return harness;
}

/** The same app with a video open and a file loaded as each track. */
async function visitWithTracks(harness: AppHarness): Promise<AppHarness> {
  await harness.open("Episode 1.mp4");
  await harness.pickFile(1, srtFile("one.srt"));
  await harness.pickFile(2, srtFile("two.srt"));
  return harness;
}

/** Chooses a font size for a track. */
function setFontSize(
  { app }: AppHarness,
  track: TrackNumber,
  percent: number,
): void {
  app.commands.run({ id: "sub.set-font-size", args: { track, percent } });
}

/** The record of the App settings as it is stored; null when there is none. */
async function storedSettings({
  storage,
}: AppHarness): Promise<LiveRecord<AppSettings> | null> {
  const { appSettings } = await storage.open();
  return appSettings.find(APP_SETTINGS_KEY);
}

/** Chooses a volume with the volume control. */
function setVolume({ app }: AppHarness, volume: number): void {
  app.commands.run({ id: "play.set-volume", args: { volume } });
}

describe("the App settings", () => {
  it("remember the volume (STORE-2)", async () => {
    const first = await firstVisit();
    setVolume(first, 0.4);
    await settled();

    const second = await nextVisit(first);

    expect(read(second.app.player.sound)).toEqual({
      volume: 0.4,
      muted: false,
    });
  });

  it("remember the mute without a volume nobody chose (PLAY-21)", async () => {
    const first = await firstVisit();
    first.app.commands.run({ id: "play.toggle-mute" });
    await settled();

    const second = await nextVisit(first);

    expect(read(second.app.player.sound)).toEqual({ volume: 1, muted: true });
    expect((await storedSettings(first))?.content).toEqual({
      volume: null,
      muted: true,
      fontSizePercent: { 1: null, 2: null },
    });
  });

  it("are written once for each change and not without one (STORE-10)", async () => {
    const harness = await firstVisit();
    expect(harness.storage.writes.appSettings).toBe(0);

    setVolume(harness, 0.4);
    await settled();
    expect(harness.storage.writes.appSettings).toBe(1);

    setVolume(harness, 0.4);
    await settled();
    expect(harness.storage.writes.appSettings).toBe(1);

    harness.app.commands.run({ id: "play.toggle-mute" });
    await settled();
    expect(harness.storage.writes.appSettings).toBe(2);
  });

  it("stay one record, with the time of the last change (STORE-5)", async () => {
    const first = await firstVisit();
    const start = first.clock.now();
    first.clock.advance(1000);
    setVolume(first, 0.4);
    await settled();
    const record = {
      id: "00000000-0000-4000-8000-000000000001",
      key: "app",
      schemaVersion: 1,
      modifiedAt: start + 1000,
      deleted: false,
      content: {
        volume: 0.4,
        muted: false,
        fontSizePercent: { 1: null, 2: null },
      },
    };
    expect(await storedSettings(first)).toEqual(record);

    first.clock.advance(1000);
    setVolume(first, 0.5);
    await settled();
    expect(await storedSettings(first)).toEqual({
      ...record,
      modifiedAt: start + 2000,
      content: { ...record.content, volume: 0.5 },
    });

    const second = await nextVisit(first);
    second.clock.advance(1000);
    setVolume(second, 0.6);
    await settled();
    expect(await storedSettings(second)).toEqual({
      ...record,
      modifiedAt: start + 3000,
      content: { ...record.content, volume: 0.6 },
    });
  });
});

describe("the font size chosen for a track", () => {
  it.each(TRACKS)(
    "is what Track $track starts with on the next visit (STORE-2)",
    async ({ track, other }) => {
      const first = await visitWithTracks(await firstVisit());
      setFontSize(first, track, 7);
      await settled();

      const second = await visitWithTracks(await nextVisit(first));

      expect(read(second.track(track).fontSizePercent)).toBe(7);
      expect(read(second.track(other).fontSizePercent)).toBe(5);
    },
  );

  it("is not told as a change of the sound", async () => {
    const harness = await visitWithTracks(await firstVisit());
    let told = 0;
    harness.app.player.sound.subscribe(() => (told += 1));

    setFontSize(harness, 1, 7);

    // Only the call that every subscription begins with.
    expect(told).toBe(1);
  });

  it("is written once, and not without a change or a track (STORE-10)", async () => {
    const harness = await firstVisit();
    setFontSize(harness, 1, 7);
    await visitWithTracks(harness);
    setFontSize(harness, 1, 5);
    await settled();
    expect(harness.storage.writes.appSettings).toBe(0);

    setFontSize(harness, 1, 7);
    await settled();
    setFontSize(harness, 1, 7);
    await settled();

    expect(harness.storage.writes.appSettings).toBe(1);
    expect((await storedSettings(harness))?.content).toEqual({
      volume: null,
      muted: false,
      fontSizePercent: { 1: 7, 2: null },
    });
  });
});

describe("a change made before the App settings are read", () => {
  it("wins over the stored value and is written with the others", async () => {
    const first = await firstVisit();
    setVolume(first, 0.4);
    await settled();
    const { storage, clock, idGenerator } = first;
    const before = await storedSettings(first);
    const letGo = storage.holdOpen();

    const second = new AppHarness({ storage, clock, idGenerator });
    second.app.commands.run({ id: "play.toggle-mute" });
    await settled();
    expect(read(second.app.player.sound)).toEqual({ volume: 1, muted: true });

    letGo();
    await settled();
    expect(read(second.app.player.sound)).toEqual({ volume: 0.4, muted: true });
    expect(storage.writes.appSettings).toBe(2);
    expect(await storedSettings(second)).toEqual({
      ...before,
      content: {
        volume: 0.4,
        muted: true,
        fontSizePercent: { 1: null, 2: null },
      },
    });
  });

  it("is written also when nothing is stored yet", async () => {
    const harness = new AppHarness();
    setVolume(harness, 0.4);
    await settled();

    expect(harness.storage.writes.appSettings).toBe(1);
    expect((await storedSettings(harness))?.content.volume).toBe(0.4);
  });

  it.each([
    // Only a step up unmutes (PLAY-23), so this one says nothing about mute.
    {
      name: "keeps the stored mute when it is a volume step down",
      commands: [STEP_DOWN],
      sound: { volume: 0.95, muted: true },
    },
    {
      name: "unmutes when it is a volume step up",
      commands: [STEP_DOWN, STEP_UP],
      sound: { volume: 1, muted: false },
    },
    {
      name: "unmutes when it is a chosen volume (PLAY-26)",
      commands: [{ id: "play.set-volume", args: { volume: 0.3 } }],
      sound: { volume: 0.3, muted: false },
    },
  ] as const)("$name", async ({ commands, sound }) => {
    const first = await firstVisit();
    setVolume(first, 0.4);
    first.app.commands.run({ id: "play.toggle-mute" });
    await settled();
    const { storage } = first;
    const letGo = storage.holdOpen();

    const second = new AppHarness({ storage });
    for (const command of commands) second.app.commands.run(command);
    letGo();
    await settled();

    expect(read(second.app.player.sound)).toEqual(sound);
  });
});
