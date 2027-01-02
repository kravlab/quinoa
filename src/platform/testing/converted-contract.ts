// The PlayerEngine contract of the engine that converts, on one clip (ADR 0005).
import { describeOneTrackContract } from "../../core/player-engine.contract.ts";
import type { PickedFile } from "../../core/file-access.ts";
import type { PictureSize } from "../../core/player-engine.ts";
import { deletedVideo, oldVideoFixture, videoFixture } from "./video-files.ts";
import { startConvertingEngine } from "./video-harness.ts";

/** How a clip differs from most of them. */
interface ClipOptions {
  /** Left out for the clips that are not made for phones. */
  readonly playableSize?: PictureSize;
  /** Gives the playable video; left out where the clip as it is will do. */
  readonly playable?: (clip: string) => Promise<PickedFile>;
}

/** Really waits. */
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs the whole contract with the old clip `clip` as the playable video. The
 * containers differ in where their clocks start, what they tell about the
 * duration and how they are sought in, so one clip does not stand for another.
 */
export function describeConvertedContract(
  clip: string,
  {
    playableSize = { width: 160, height: 90 },
    playable = oldVideoFixture,
  }: ClipOptions = {},
): void {
  describeOneTrackContract(`ConvertingEngine of ${clip}`, async () => {
    const { engine, container } = startConvertingEngine();
    return {
      engine,
      container,
      playable: await playable(clip),
      playableSize,
      unplayable: await videoFixture("not-a-video.mp4"),
      unreadable: await deletedVideo(),
      surfaceCount: () => container.querySelectorAll("video").length,
      letTimePass: wait,
      // startConvertingEngine cleans up by itself.
      dispose: () => {},
    };
  });
}
