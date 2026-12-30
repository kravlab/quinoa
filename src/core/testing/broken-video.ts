// What the tests about a video that stops working while it is open share.
import { read } from "../observable.ts";
import type { AppHarness } from "./app-harness.ts";
import { playbackSessionOf, withVideo } from "./open-video.ts";

/** The code of PLAY-19 about the video of `withVideo`, which it names. */
export const PLAY_FAILED = {
  code: "play.failed",
  params: { file: "Episode 1.mp4" },
};

/** The app with a 10 s video that broke while it played, 4 s in. */
export async function withBrokenVideo(): Promise<AppHarness> {
  const harness = await withVideo();
  harness.app.commands.run({ id: "play.toggle" });
  harness.engine.advance(4000);
  harness.engine.fail(new Error("decode"));
  return harness;
}

/** The failure the open Playback session shows now. */
export function failureOf(harness: AppHarness) {
  return read(playbackSessionOf(harness).failure);
}
