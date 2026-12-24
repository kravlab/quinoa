// What the tests about a video that stops working while it is open share.
import { read } from "../observable.ts";
import type { Playback } from "../player-engine.ts";
import type { PlaybackSession } from "../player.ts";
import { AppHarness } from "./app-harness.ts";

/** The code of PLAY-19, which has no parameters. */
export const PLAY_FAILED = { code: "play.failed", params: {} };

/** The app with a 10 s video open. */
export async function withVideo(): Promise<AppHarness> {
  const harness = new AppHarness();
  await harness.open("Episode 1.mp4");
  return harness;
}

/** The app with a 10 s video that broke while it played, 4 s in. */
export async function withBrokenVideo(): Promise<AppHarness> {
  const harness = await withVideo();
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  harness.engine.fail(new Error("decode"));
  return harness;
}

/** The open Playback session, which the test expects to be there. */
export function sessionOf({ playbackSession }: AppHarness): PlaybackSession {
  if (!playbackSession) throw new Error("No Playback session is open.");
  return playbackSession;
}

/** What the open Playback session reports now. */
export function playbackOf(harness: AppHarness): Playback {
  return read(sessionOf(harness).playback);
}

/** The failure the open Playback session shows now. */
export function failureOf(harness: AppHarness) {
  return read(sessionOf(harness).failure);
}
