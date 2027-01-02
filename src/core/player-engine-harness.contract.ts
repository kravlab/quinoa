// What a test of the PlayerEngine contract is given. In a file of its own, so
// that no part of the contract imports the file that puts the parts together.
import type { PickedFile } from "./file-access.ts";
import { read } from "./observable.ts";
import type {
  EngineContainer,
  PictureSize,
  Playback,
  PlayerEngine,
} from "./player-engine.ts";

/** An engine that has opened nothing yet, with what the contract needs. */
export interface PlayerEngineHarness {
  readonly engine: PlayerEngine;
  /** A video at least 2 s long. */
  readonly playable: PickedFile;
  /** The size of the picture of the playable video. */
  readonly playableSize: PictureSize;
  /** A file that can be read but is no video the engine can play. */
  readonly unplayable: PickedFile;
  /** A video whose bytes can no longer be read. */
  readonly unreadable: PickedFile;
  /**
   * A video that the browser cannot play and the decoder of old formats might,
   * while that decoder is absent (ADR 0005). Left out by a harness whose engine
   * cannot know of the decoder; the test about it is then skipped.
   */
  readonly needsDecoder?: PickedFile;
  /**
   * A video at least 3 s long with two Audio tracks that the engine can play. The
   * second one is heard first.
   */
  readonly twoAudio: PickedFile;
  /** A video with two Audio tracks, of which the engine can play only the second. */
  readonly unplayableAudio: PickedFile;
  /**
   * From now on `twoAudio` cannot be changed to let another Audio track be heard;
   * the one heard now still can.
   */
  breakSwitching(): void;
  readonly container: EngineContainer;
  /** How many surfaces of the engine are in `container`. */
  surfaceCount(): number;
  /** Really waits, or moves the time of a fake on. */
  letTimePass(ms: number): Promise<void>;
  /** Frees what the harness and its engine hold; called after every test. */
  dispose(): void | Promise<void>;
}

/** What the contract needs for all but its part about the Audio tracks. */
export type OneTrackHarness = Omit<
  PlayerEngineHarness,
  "twoAudio" | "unplayableAudio" | "breakSwitching"
>;

/** Gives a harness that is disposed of when the test ends. */
export type StartHarness<
  Harness extends OneTrackHarness = PlayerEngineHarness,
> = () => Promise<Harness>;

/** How far a reported time may be from the expected one. */
export const TOLERANCE_MS = 100;

/**
 * By less than this an engine may be before a position that it is back at: Chrome was
 * measured to cut a position to whole microseconds. PLAY-7 makes up for the same round
 * trip through seconds in another way, by seeking 1 ms past the start of a Cue.
 */
export const ROUNDING_MS = 1;

/** Lets time pass until the Playback meets `condition`, and gives that Playback. */
export async function reach(
  harness: OneTrackHarness,
  condition: (playback: Playback) => boolean,
): Promise<Playback> {
  for (let waited = 0; waited < 4000; waited += 50) {
    const playback = read(harness.engine.playback);
    if (condition(playback)) return playback;
    await harness.letTimePass(50);
  }
  const last = JSON.stringify(read(harness.engine.playback));
  throw new Error(`The engine never got there; its last Playback is ${last}`);
}

/** Plays the last moments of the opened video and gives the Playback after them. */
export async function playToEnd(harness: OneTrackHarness): Promise<Playback> {
  const { durationMs } = read(harness.engine.playback);
  const nearEnd = (durationMs ?? 0) - 300;
  harness.engine.seekTo(nearEnd);
  await reach(harness, ({ timeMs }) => timeMs > nearEnd - TOLERANCE_MS);
  harness.engine.play();
  // A browser may report the end before the pause that comes with it.
  return reach(harness, ({ ended, paused }) => ended && paused);
}
