// What happens while the Video state of a new video is still looked up (OPEN-9,
// OPEN-10), through the app: any part of it may take long, or never end.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeAppStorage } from "./testing/fake-app-storage.ts";
import type { FakePickedFile } from "./testing/fake-picked-file.ts";
import { playbackOf } from "./testing/open-video.ts";
import { namedFile } from "./testing/video-file.ts";

/** The names of the videos that have been open, the oldest first. */
function openedIn({ app }: AppHarness): string[] {
  const names: string[] = [];
  app.player.playbackSession.subscribe((session) => {
    if (session) names.push(session.fileName);
  });
  return names;
}

/** An app whose storage is open. */
async function started(): Promise<AppHarness> {
  const harness = new AppHarness();
  await settled();
  return harness;
}

/** An app that is held up, and what lets it go on. */
interface HeldUp {
  readonly harness: AppHarness;
  readonly letGo: () => void;
}

/** The parts of the lookup of `file`, each with an app held up in it. */
const PARTS: readonly {
  readonly part: string;
  readonly holdUp: (file: FakePickedFile) => Promise<HeldUp>;
}[] = [
  {
    part: "the read of the file",
    async holdUp(file) {
      return { harness: await started(), letGo: file.holdReads() };
    },
  },
  {
    part: "the digest",
    async holdUp() {
      const harness = await started();
      return { harness, letGo: harness.hasher.hold() };
    },
  },
  {
    part: "the opening of the storage",
    holdUp() {
      const storage = new FakeAppStorage();
      const letGo = storage.holdOpen();
      return Promise.resolve({ harness: new AppHarness({ storage }), letGo });
    },
  },
  {
    part: "the lookup",
    async holdUp() {
      const harness = await started();
      return { harness, letGo: harness.storage.holdReads() };
    },
  },
];

describe("a lookup that takes long", () => {
  it.each(PARTS)(
    "is given up for a newer pick during $part",
    async ({ holdUp }) => {
      const file = namedFile("Episode 1.mp4");
      const { harness, letGo } = await holdUp(file);
      const opened = openedIn(harness);
      await harness.open(file);
      const [first] = harness.engines;
      expect(opened).toEqual([]);

      await harness.open("Episode 2.mp4");

      expect(first?.closed).toBe(true);
      letGo();
      await settled();
      expect(opened).toEqual(["Episode 2.mp4"]);
      expect(harness.engine.closed).toBe(false);
      // A cancellation is not an error (ARCH-23).
      expect(harness.logger.entries).toEqual([]);
    },
  );

  it("leaves the open session to the user until it has ended", async () => {
    const harness = await started();
    await harness.open("Episode 1.mp4");
    const current = harness.playbackSession;
    const [engine] = harness.engines;
    const letGo = harness.hasher.hold();
    await harness.open("Episode 2.mp4");

    harness.app.commands.run({ id: "play.toggle" });
    engine?.advance(3000);
    harness.app.commands.run({ id: "play.seek-step", args: { ms: 1000 } });

    expect(harness.playbackSession).toBe(current);
    expect(engine && read(engine.playback)).toMatchObject({
      timeMs: 4000,
      paused: false,
    });
    letGo();
    await settled();
    expect(harness.playbackSession?.fileName).toBe("Episode 2.mp4");
    expect(playbackOf(harness).timeMs).toBe(0);
  });

  it("does not hold up the report that the video cannot be opened", async () => {
    const harness = await started();
    harness.hasher.hold();
    harness.nextOpen({ reason: "unsupported" });

    await harness.open("Episode 1.mp4");

    expect(harness.openFailure?.code).toBe("open.video-cannot-open");
    expect(harness.engine.closed).toBe(true);
  });
});

describe("a lookup that fails", () => {
  it("is not told of a video that does not open (OPEN-12)", async () => {
    const harness = await started();
    harness.hasher.failWith(new Error("broken"));
    harness.nextOpen("pending");
    await harness.open("Episode 1.mp4");

    harness.engine.settleOpen({ reason: "unreadable" });
    await settled();

    expect(harness.notices.map(({ code }) => code)).toEqual([
      "open.video-cannot-open",
    ]);
  });

  it("is not told once the video was given up", async () => {
    const harness = await started();
    const file = namedFile("Episode 1.mp4");
    const letGo = file.holdReads();
    await harness.open(file);
    await harness.open("Episode 2.mp4");

    file.makeUnreadable();
    letGo();
    await settled();

    expect(harness.logger.entries).toEqual([]);
  });
});
