// Two tabs that write the same record: each writes all of its own, and the last
// writer wins (STORE-12).
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { withVideo } from "./testing/open-video.ts";
import { srtFile } from "./testing/srt-file.ts";
import { nextVisit, storedOf } from "./testing/stored-video.ts";

/** Two tabs with the same video open, in which nothing was changed yet. */
async function twoTabs(): Promise<[AppHarness, AppHarness]> {
  const first = await withVideo();
  const second = await nextVisit(first);
  await second.open("Episode 1.mp4");
  return [first, second];
}

describe("two tabs with the same video", () => {
  it("each write their whole Video state and take over nothing", async () => {
    const [first, second] = await twoTabs();
    first.app.commands.run({ id: "play.set-speed", args: { speed: 1.5 } });
    await settled();

    await second.pickFile(1, srtFile("one.srt"));
    const bySecond = await storedOf(second, "Episode 1.mp4");
    expect(bySecond?.content).toMatchObject({
      speed: 1,
      tracks: { 1: { fileName: "one.srt" } },
    });

    first.app.commands.run({ id: "play.seek-to", args: { ms: 7000 } });
    await settled();
    const byFirst = await storedOf(first, "Episode 1.mp4");
    expect(byFirst?.content).toEqual({
      speed: 1.5,
      positionMs: 7000,
      tracks: { 1: null, 2: null },
    });
  });
});

describe("two tabs that change the App settings", () => {
  it("each write all of them and take over nothing", async () => {
    const [first, second] = await twoTabs();
    first.app.commands.run({ id: "play.set-volume", args: { volume: 0.4 } });
    await settled();

    second.app.commands.run({ id: "app.set-ui", args: { ui: "mobile" } });
    await settled();

    expect(read(second.app.player.sound).volume).toBe(1);
    const { app } = await nextVisit(first);
    expect(read(app.uiChoice)).toBe("mobile");
    expect(read(app.player.sound).volume).toBe(1);
  });
});
