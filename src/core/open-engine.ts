// How core gets an engine that has opened a file, both for a newly picked video
// and for Retry (PLAY-19).
import { switchTo, type AudioSwitch } from "./audio/audio-switch.ts";
import type { AudioTrack } from "./audio/audio-track.ts";
import type { PickedFile } from "./file-access.ts";
import { read } from "./observable.ts";
import type { PlayerEngine } from "./player-engine.ts";
import { untilAborted } from "./until-aborted.ts";

/**
 * Why core cancels an opening (ARCH-23): another one takes its place, or what it
 * was for is gone.
 */
export class Superseded extends Error {}

/**
 * Makes an engine, opens `file` with it while `alongside` runs, puts the Audio
 * track of `audioTrack` in place, and hands the engine and what `alongside` gave
 * to `adopt` at once: nothing can cancel, or want another Audio track, between the
 * last look at `signal` and `adopt`. Resolves to what `adopt` returns. When the
 * opening or `alongside` fails or is cancelled, the engine is closed without
 * waiting for the other, `adopt` is not called and the rejection is thrown on. A
 * switch that fails keeps nothing from opening: `adopt` gets the last one made, or
 * null when what is heard is what was wanted anyway.
 */
export async function openWithNewEngine<Found, T>(
  {
    createEngine,
    file,
    signal,
    alongside,
    audioTrack,
  }: {
    createEngine: (file: PickedFile) => PlayerEngine;
    file: PickedFile;
    signal: AbortSignal;
    /** What else `adopt` needs, begun at the same time (OPEN-9). */
    alongside: () => Promise<Found>;
    /**
     * Which Audio track is to be heard, as of the call; null leaves it as it is.
     * Asked again after each switch, during which the answer may have changed.
     */
    audioTrack: (engine: PlayerEngine, found: Found) => AudioTrack | null;
  },
  adopt: (engine: PlayerEngine, audio: AudioSwitch | null, found: Found) => T,
): Promise<T> {
  const engine = createEngine(file);
  let found: Found;
  /** The switch made last; null when none was needed. */
  let audio = null as AudioSwitch | null;
  try {
    [found] = await Promise.all([alongside(), engine.open(file, signal)]);
    for (;;) {
      // It may have fired after what was waited for but before this line.
      signal.throwIfAborted();
      const wanted = audioTrack(engine, found);
      // Tried already, well or not.
      if (wanted?.number === audio?.track.number) break;
      if (!wanted || wanted.number === read(engine.currentAudioTrack)) {
        audio = null;
        break;
      }
      audio = await untilAborted(switchTo(engine, wanted), signal);
    }
  } catch (cause) {
    engine.close();
    throw cause;
  }
  return adopt(engine, audio, found);
}
