// What the tests about an open video share.
import { read } from "../observable.ts";
import type { Playback } from "../player-engine.ts";
import type { PlaybackSession } from "../player.ts";
import { AppHarness } from "./app-harness.ts";

/** The app with a video of this length open, 10 s unless it matters. */
export async function withVideo(
  durationMs: number | null = 10_000,
): Promise<AppHarness> {
  const harness = new AppHarness();
  harness.nextOpen({ durationMs });
  await harness.open("Episode 1.mp4");
  return harness;
}

/** The open Playback session, which the test expects to be there. */
export function playbackSessionOf({
  playbackSession,
}: AppHarness): PlaybackSession {
  if (!playbackSession) throw new Error("No Playback session is open.");
  return playbackSession;
}

/** What the open Playback session reports now. */
export function playbackOf(harness: AppHarness): Playback {
  return read(playbackSessionOf(harness).playback);
}
