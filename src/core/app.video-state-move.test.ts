// A Video state stored under the key of an older fingerprint rule (OPEN-11),
// through the app. There is only one rule so far, so the tests make newer ones.
import { describe, expect, it } from "vitest";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { playbackOf } from "./testing/open-video.ts";
import {
  recordOf,
  storedOf,
  storedUnder,
  storeVideo,
  visitWith,
} from "./testing/stored-video.ts";
import {
  FINGERPRINT_RULES,
  type FingerprintRule,
} from "./video-fingerprint.ts";

/** A rule that came after the ones there are. */
const NEWER: FingerprintRule = {
  version: "v2",
  compute: ({ size }) => Promise.resolve(`v2:${size}`),
};

/** Its key of "Episode 1.mp4". */
const NEW_KEY = "v2:13";

/** What was stored before the newer rule came. */
const RECORD = recordOf("Episode 1.mp4", { speed: 1.5, positionMs: 4000 });

/** The app with the newer rule, on what was stored before it. */
const updatedApp = (): Promise<AppHarness> =>
  visitWith(RECORD, { fingerprintRules: [NEWER, ...FINGERPRINT_RULES] });

describe("a Video state under an older key", () => {
  it("is used and moved to the current key, with its id", async () => {
    const harness = await updatedApp();

    await harness.open("Episode 1.mp4");

    expect(playbackOf(harness).timeMs).toBe(4000);
    expect(await storedUnder(harness, NEW_KEY)).toEqual({
      ...RECORD,
      key: NEW_KEY,
      modifiedAt: harness.clock.now(),
    });
    expect(await storedOf(harness, "Episode 1.mp4")).toBeNull();
  });

  it("is used also when the move fails, which the next write retries", async () => {
    const harness = await updatedApp();
    harness.storage.failWrites(new Error("broken"));

    await harness.open("Episode 1.mp4");

    expect(playbackOf(harness).timeMs).toBe(4000);
    expect(harness.notices).toEqual([
      { code: "store.state-not-saved", params: { reason: "other" } },
    ]);
    expect(await storedOf(harness, "Episode 1.mp4")).toEqual(RECORD);

    harness.storage.restore();
    harness.app.commands.run({ id: "play.seek-to", args: { ms: 6000 } });
    await settled();

    const moved = await storedUnder(harness, NEW_KEY);
    expect(moved).toMatchObject({ id: RECORD.id, content: { speed: 1.5 } });
    expect(moved?.content.positionMs).toBe(6000);
    expect(await storedOf(harness, "Episode 1.mp4")).toBeNull();
  });

  it("is not moved for a video that does not open", async () => {
    const harness = await updatedApp();
    harness.nextOpen("pending");
    await harness.open("Episode 1.mp4");

    harness.engine.settleOpen({ reason: "unreadable" });
    await settled();

    expect(await storedOf(harness, "Episode 1.mp4")).toEqual(RECORD);
  });

  it("is that of the newest rule which has one", async () => {
    const newest: FingerprintRule = {
      version: "v3",
      compute: ({ size }) => Promise.resolve(`v3:${size}`),
    };
    const harness = await visitWith(RECORD, {
      fingerprintRules: [newest, NEWER, ...FINGERPRINT_RULES],
    });
    await storeVideo(harness.storage, {
      ...recordOf("Episode 1.mp4", { positionMs: 7000 }),
      id: "22222222-2222-4222-8222-222222222222",
      key: NEW_KEY,
    });

    await harness.open("Episode 1.mp4");

    expect(playbackOf(harness).timeMs).toBe(7000);
    expect(await storedOf(harness, "Episode 1.mp4")).toEqual(RECORD);
  });
});
