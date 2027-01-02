// Opening the file of a Playback session again with a new engine: Retry of a video
// that failed (PLAY-24), and of a working one once the decoder that its engine
// lacked is there (ADR 0005).
import { chooseAudioTrack } from "./audio/audio-choice.ts";
import type { AudioPreferenceMemory } from "./audio/audio-preference.ts";
import type { AudioSwitch } from "./audio/audio-switch.ts";
import type { AudioTrack } from "./audio/audio-track.ts";
import type { SessionAudio } from "./audio/session-audio.ts";
import { UNEXPECTED_ERROR } from "./codes.ts";
import type { PickedFile } from "./file-access.ts";
import { read, type Observable } from "./observable.ts";
import { openWithNewEngine, Superseded } from "./open-engine.ts";
import {
  VideoOpenError,
  type Playback,
  type PlayerEngine,
} from "./player-engine.ts";
import type { Reporter } from "./reporter.ts";
import type { PlaybackFailure } from "./session.ts";

/** The two ways to open the file of one session again. */
export interface Reopening {
  /** As `PlaybackSessionControls.retry` says. */
  retry(): Promise<void>;
  /** As `PlaybackSessionController.reopen` says. */
  reopen(): Promise<void>;
  /** Gives up the one under way. */
  cancel(): void;
}

/** Opens `file` again for a session whose engine `swapIn` replaces. */
export function createReopening({
  createEngine,
  file,
  playback,
  failure,
  playFailed,
  sessionAudio,
  audioPreference,
  reporter,
  swapIn,
}: {
  createEngine: (file: PickedFile) => PlayerEngine;
  file: PickedFile;
  /** What the session shows of its engine. */
  playback: Observable<Playback>;
  /** Holds something while the video has failed. */
  failure: Observable<PlaybackFailure | null>;
  /** What is said, or logged, about a file that cannot be opened again. */
  playFailed: PlaybackFailure;
  sessionAudio: SessionAudio;
  audioPreference: AudioPreferenceMemory;
  reporter: Reporter;
  /** Puts an engine that has opened the file in the place of the one before. */
  swapIn: (next: PlayerEngine, audio: AudioSwitch | null) => void;
}): Reopening {
  /** Cancels the opening begun last; does nothing once that one has ended. */
  let opening: AbortController | null = null;
  const cancel = () => opening?.abort(new Superseded());

  /**
   * Opens the file with a new engine, puts the Audio track of `audioTrack` in
   * place and gives the engine to `adopt`; `onRefused` gets why a file cannot be
   * opened. A newer call or `cancel` gives it up (ARCH-23).
   */
  const openAgain = async (
    audioTrack: (engine: PlayerEngine) => AudioTrack | null,
    adopt: (next: PlayerEngine, audio: AudioSwitch | null) => void,
    onRefused: (cause: VideoOpenError) => void,
  ) => {
    cancel();
    opening = new AbortController();
    const { signal } = opening;
    try {
      // All that the new engine needs is known.
      const alongside = () => Promise.resolve();
      await openWithNewEngine(
        { createEngine, file, signal, alongside, audioTrack },
        adopt,
      );
    } catch (cause) {
      if (signal.aborted) return;
      if (!(cause instanceof VideoOpenError)) throw cause;
      onRefused(cause);
    }
  };

  return {
    async retry() {
      if (!read(failure)) return;
      await openAgain(sessionAudio.forRetry, swapIn, (cause) =>
        reporter.report(playFailed, cause),
      );
    },
    async reopen() {
      // A failed video is for Retry, which opens it with the new engine too.
      if (read(failure)) return;
      await openAgain(
        // As when a video opens: none was heard of which to stay with.
        (engine) =>
          chooseAudioTrack(
            engine.audioTracks(),
            sessionAudio.state().audioTrack,
            audioPreference.current(),
          ),
        (next, audio) => {
          const { paused } = read(playback);
          swapIn(next, audio);
          if (paused) return;
          // A browser that refuses leaves the video paused.
          void next
            .play()
            .catch((cause) => reporter.logOnly(UNEXPECTED_ERROR, cause));
        },
        // The video goes on as it was.
        (cause) => reporter.logOnly(playFailed, cause),
      );
    },
    cancel,
  };
}
