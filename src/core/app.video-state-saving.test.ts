// When the Video state of the open video is written, and what is in it
// (STORE-10 to STORE-12), through the app.
import { describe, expect, it } from "vitest";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { withVideo } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";
import { storedOf } from "./testing/stored-video.ts";
import { rememberedTrack } from "./testing/tracks-harness.ts";

const cause = new Error("broken");

describe("the record of a video", () => {
  it("is written whole at once when a track or the speed changes", async () => {
    const harness = await withVideo();
    const start = harness.clock.now();
    harness.clock.advance(1000);
    await harness.pickFile(2, srtFile("two.srt"));
    const record = {
      id: "00000000-0000-4000-8000-000000000001",
      key: "v1:13:bb8ba3675304af0089bff6787f3d885bdf1c3571372bda959326cf34266fb2ed",
      schemaVersion: 1,
      modifiedAt: start + 1000,
      deleted: false,
      content: {
        speed: 1,
        positionMs: 0,
        tracks: { 1: null, 2: rememberedTrack({ fileName: "two.srt" }) },
      },
    };
    expect(await storedOf(harness, "Episode 1.mp4")).toEqual(record);

    harness.clock.advance(1000);
    harness.app.commands.run({ id: "play.set-speed", args: { speed: 1.5 } });
    await settled();

    expect(await storedOf(harness, "Episode 1.mp4")).toEqual({
      ...record,
      modifiedAt: start + 2000,
      content: { ...record.content, speed: 1.5 },
    });
    expect(harness.storage.writes.videoStates).toBe(2);
  });

  it("is not written when the speed stays the same", async () => {
    const harness = await withVideo();

    harness.app.commands.run({ id: "play.set-speed", args: { speed: 1 } });
    await settled();

    expect(harness.storage.writes.videoStates).toBe(0);
  });
});

/** The app with a 10 s video that has played for 4 s. */
async function withPlaying(): Promise<AppHarness> {
  const harness = await withVideo();
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  await settled();
  expect(harness.storage.writes.videoStates).toBe(0);
  return harness;
}

/** The position that is stored for the video of `withPlaying`. */
const storedPosition = async (harness: AppHarness) =>
  (await storedOf(harness, "Episode 1.mp4"))?.content.positionMs;

describe("the position", () => {
  it.each([
    {
      name: "a pause",
      act: ({ app }: AppHarness) => app.commands.run({ id: "play.toggle" }),
      positionMs: 4000,
    },
    {
      name: "a playback failure (PLAY-24)",
      act: ({ engine }: AppHarness) => engine.fail(cause, { paused: false }),
      positionMs: 4000,
    },
    {
      name: "the end, as the start (STORE-6)",
      act: ({ engine }: AppHarness) => engine.advance(6000),
      positionMs: 0,
    },
  ])("is written at $name", async ({ act, positionMs }) => {
    const harness = await withPlaying();

    act(harness);
    await settled();

    expect(await storedPosition(harness)).toBe(positionMs);
    expect(harness.storage.writes.videoStates).toBe(1);
  });

  // The Cues of the track start at 1 s and at 3 s; a move goes 1 ms further
  // (PLAY-7).
  it.each([
    { call: { id: "play.seek-to", args: { ms: 7000 } }, positionMs: 7000 },
    { call: { id: "play.seek-step", args: { ms: -1500 } }, positionMs: 2500 },
    { call: { id: "cue.previous" }, positionMs: 1001 },
    { call: { id: "play.stop" }, positionMs: 0 },
  ] as const)("is written at $call.id", async ({ call, positionMs }) => {
    const harness = await withPlaying();
    await harness.pickFile(1, srtFile("one.srt"));

    harness.app.commands.run(call);
    await settled();

    expect(await storedPosition(harness)).toBe(positionMs);
  });

  it("is written when the video is closed, with its tracks", async () => {
    const harness = await withPlaying();
    await harness.pickFile(1, srtFile("one.srt"));
    harness.engine.advance(1000);

    await harness.open("Episode 2.mp4");

    const stored = await storedOf(harness, "Episode 1.mp4");
    expect(stored?.content).toMatchObject({
      positionMs: 5000,
      tracks: { 1: { fileName: "one.srt" }, 2: null },
    });
    // The new video has changed nothing yet.
    expect(await storedOf(harness, "Episode 2.mp4")).toBeNull();
  });

  it("is written when the page is hidden", async () => {
    const harness = await withPlaying();

    harness.app.pageHidden();
    await settled();

    expect(await storedPosition(harness)).toBe(4000);
  });

  it("is the one a user went back to after the end", async () => {
    const harness = await withPlaying();
    harness.engine.advance(6000);

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 3000 } });
    await settled();

    expect(await storedPosition(harness)).toBe(3000);
  });

  it("is the one a failed video was moved to (PLAY-24)", async () => {
    const harness = await withPlaying();
    harness.engine.fail(cause);

    harness.app.commands.run({ id: "play.seek-to", args: { ms: 8000 } });
    await settled();

    expect(await storedPosition(harness)).toBe(8000);
  });
});
