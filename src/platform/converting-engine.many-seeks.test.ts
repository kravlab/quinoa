// Seeks in a long file that come faster than the engine can convert (PLAY-29), as when
// the user drags the timeline.
import { expect, it, vi } from "vitest";
import { AVI_EVERY, repeatedClock } from "./testing/repeated-avi.ts";
import { runningWorkers } from "./testing/running-workers.ts";
import { colourAfter } from "./testing/shown-colour.ts";
import { openConverted } from "./testing/video-harness.ts";

/** Copies of the clip that make two hours. */
const TIMES = 900;

/** Positions all over the file, in ms. */
const positions = Array.from(
  { length: 20 },
  (_, number) => ((number * 331) % TIMES) * AVI_EVERY * 1000 + 500,
);

/** What runs while one file is open. */
const WORKERS = [
  "conversion-worker.ts",
  "filter-worker.ts",
  "filter-worker.ts",
];

/** Moves `engine` to all positions, faster than it can show them. */
async function seekAround(engine: { seekTo(ms: number): void }) {
  for (const ms of positions) {
    engine.seekTo(ms);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

it.each([true, false])(
  "ends at the last one of many seeks (with an index: %s)",
  async (hasIndex) => {
    const { engine, video } = await openConverted(
      await repeatedClock({ times: TIMES, hasIndex }),
    );

    await seekAround(engine);
    // At cyan, the sixth second.
    const last = (700 * AVI_EVERY + 5.5) * 1000;
    const shown = await colourAfter(video, () => engine.seekTo(last));

    expect(shown).toBe("cyan");
    expect(video.currentTime).toBe(last / 1000);
    expect(await runningWorkers()).toEqual(WORKERS);
  },
);

it("ends its Workers when it is closed amid many seeks", async () => {
  const { engine } = await openConverted(
    await repeatedClock({ times: TIMES, hasIndex: false }),
  );
  await seekAround(engine);

  engine.close();

  await vi.waitFor(async () => expect(await runningWorkers()).toEqual([]));
});
