// One open Playback session: the engine that plays its video and what can be
// done with it. Which video becomes the session is the player's business.
import type { Report } from "./codes.ts";
import type { PickedFile } from "./file-access.ts";
import type { Notices } from "./notices.ts";
import { createValue, read, type Observable } from "./observable.ts";
import { openWithNewEngine, Superseded } from "./open-engine.ts";
import {
  VideoOpenError,
  type EngineContainer,
  type Playback,
  type PlayerEngine,
} from "./player-engine.ts";
import type { Reporter } from "./reporter.ts";
import type { Sound } from "./sound.ts";
import { stepSpeed, type Speed } from "./speed.ts";
import type { CueMove } from "./subtitles/cue-navigation.ts";
import type { SubtitleDecoding } from "./subtitles/decoding.ts";
import {
  createSessionTracks,
  type SessionTracks,
} from "./subtitles/session-tracks.ts";
import {
  createPopUp,
  type PopUpControls,
  type PopUpController,
} from "./translation/pop-up.ts";
import type { TranslationSourceType } from "./translation/translation-source.ts";

/** Why the video of a Playback session stopped working (PLAY-19). */
export type PlaybackFailure = Extract<Report, { code: "play.failed" }>;

const PLAY_FAILED: PlaybackFailure = { code: "play.failed", params: {} };

/**
 * The Playback session as the UI sees it. What changes playback is missing here:
 * that goes through the commands (ARCH-7).
 */
export interface PlaybackSession {
  readonly fileName: string;
  /** After a failure it holds the position that Retry reopens at (PLAY-24). */
  readonly playback: Observable<Playback>;
  /** Every newly opened video starts at 1 (PLAY-20). */
  readonly speed: Observable<Speed>;
  /** What the video area shows inline (ERR-4); null while the video works. */
  readonly failure: Observable<PlaybackFailure | null>;
  /** null until a subtitle file is loaded as that track (OPEN-3, PLAY-14). */
  readonly tracks: SessionTracks["tracks"];
  /** Which Encoding item the user asked for last, to open it (ERR-12). */
  readonly encodingRequest: SessionTracks["encodingRequest"];
  /** The open Translation pop-up; null while it is closed (POP-7). */
  readonly popUp: PopUpController["popUp"];
  /** The last change to tell the user about, to show it (SUB-37). */
  readonly feedback: SessionTracks["feedback"];
  /** Shows the picture in `container`, or moves it there (ARCH-10). */
  showIn(container: EngineContainer): void;
}

/** What the commands may do with the open Playback session. */
export interface PlaybackSessionControls {
  /**
   * Plays a paused video and pauses a playing one. When it plays, it gives the
   * engine's promise, so that the command waits and a refusal fails it; a pause
   * is done at once. It does nothing while the video has failed (PLAY-24).
   */
  toggle(): void | Promise<void>;
  /** Pauses and returns to the start; the session stays open (PLAY-2). */
  stop(): void;
  /** Moves the video to the nearest time it has. */
  seekTo(ms: number): void;
  /** Moves `ms` on from where the video is, or back for a negative number. */
  seekStep(ms: number): void;
  /** Seeks to where a move of Cue navigation goes, if anywhere (PLAY-7). */
  moveToCue(move: CueMove): void;
  /** Plays the video at `speed` from now on. */
  setSpeed(speed: Speed): void;
  /** Goes `steps` speeds faster, or slower for a negative number (PLAY-22). */
  stepSpeed(steps: number): void;
  /**
   * Opens the file of a failed video again with a new engine, at the position
   * the session reports and paused (PLAY-24); does nothing while the video
   * works. A newer Retry or `close` gives it up (ARCH-23). It rejects only for a
   * bug: a file that cannot be reopened leaves the failure shown.
   */
  retry(): Promise<void>;
  /** What can be done with each Subtitle track; nothing once it is closed. */
  readonly trackPlaces: SessionTracks["trackPlaces"];
  readonly popUp: PopUpControls;
}

/** A Playback session as the player, which owns it, sees it. */
export interface PlaybackSessionController extends PlaybackSessionControls {
  readonly session: PlaybackSession;
  /** Ends the session and frees its file. */
  close(): void;
}

/**
 * The session of the video that `engine` has opened from `file`; it owns the
 * engine, and gets another from `createEngine` to open the file again. Until it
 * is closed, its engine is played with what `sound` holds.
 */
export function createPlaybackSession({
  file,
  engine: openedEngine,
  createEngine,
  sound,
  subtitleDecoding,
  translationSourceTypes,
  reporter,
  notices,
}: {
  file: PickedFile;
  engine: PlayerEngine;
  createEngine: (file: PickedFile) => PlayerEngine;
  /** The volume and mute, which belong to the app. */
  sound: Observable<Sound>;
  subtitleDecoding: SubtitleDecoding;
  translationSourceTypes: readonly TranslationSourceType[];
  reporter: Reporter;
  notices: Notices;
}): PlaybackSessionController {
  let engine = openedEngine;
  /** What the session shows of its engine; a broken one changes it no more. */
  const playback = createValue<Playback>(read(engine.playback));
  const failure = createValue<PlaybackFailure | null>(null);
  /** Passes the engine's reports on until it reports an error. */
  const follow = () =>
    engine.playback.subscribe((reported) => {
      if (failure.get()) return;
      if (!reported.error) {
        playback.set(reported);
        return;
      }
      failure.set(PLAY_FAILED);
      playback.set({ ...reported, paused: true });
      // The video MUST pause (PLAY-19), whatever the engine says it does.
      engine.pause();
      reporter.report(PLAY_FAILED, reported.error.cause);
    });
  let unfollow = follow();

  /**
   * Seeks within the video, whose end may not be known. A broken engine is left
   * alone: only the position the session reports moves, for Retry (PLAY-24).
   */
  const seekTo = (ms: number) => {
    popUp.abandon();
    const { durationMs } = playback.get();
    const timeMs = Math.max(0, Math.min(ms, durationMs ?? Infinity));
    if (!failure.get()) return engine.seekTo(timeMs);
    playback.set({ ...playback.get(), timeMs, ended: false });
  };

  /** Gives the current engine the volume and mute of the app. */
  const applySound = ({ volume, muted }: Sound) => {
    engine.setVolume(volume);
    engine.setMuted(muted);
  };
  // It applies the sound at once, and then every change of it.
  const unfollowSound = sound.subscribe(applySound);
  /** Where the UI last showed the picture; null before it did. */
  let container: EngineContainer | null = null;

  const speed = createValue<Speed>(1);
  /** Changes the speed the UI sees and the one the engine plays at. */
  const setSpeed = (next: Speed) => {
    speed.set(next);
    engine.setSpeed(next);
  };

  /** Puts `next`, which has opened the file, in the place of the engine. */
  const swapIn = (next: PlayerEngine) => {
    const { timeMs } = playback.get();
    unfollow();
    engine.close();
    engine = next;
    applySound(read(sound));
    engine.setSpeed(speed.get());
    if (container) engine.showIn(container);
    // Before following it, so that the session never reports another time.
    engine.seekTo(timeMs);
    failure.set(null);
    unfollow = follow();
  };

  /** Cancels the Retry begun last; does nothing once that one has ended. */
  let retrying: AbortController | null = null;

  // They follow the session's playback, which a Retry does not replace.
  const sessionTracks = createSessionTracks({
    playback,
    subtitleDecoding,
    reporter,
    notices,
  });
  const popUp = createPopUp({
    playback,
    tracks: sessionTracks.tracks,
    sourceTypes: translationSourceTypes,
    reporter,
    // Not the user's seek, which closes the pop-up (POP-8).
    pauseAt(timeMs) {
      engine.pause();
      engine.seekTo(timeMs);
    },
    resume: () => engine.play(),
  });

  return {
    session: {
      fileName: file.name,
      playback,
      speed,
      failure,
      tracks: sessionTracks.tracks,
      encodingRequest: sessionTracks.encodingRequest,
      popUp: popUp.popUp,
      feedback: sessionTracks.feedback,
      showIn(next) {
        container = next;
        engine.showIn(next);
      },
    },
    toggle() {
      // A broken engine cannot play; Retry comes first (PLAY-24).
      if (failure.get()) return;
      popUp.abandon();
      if (playback.get().paused) return engine.play();
      engine.pause();
    },
    stop() {
      popUp.abandon();
      if (!failure.get()) engine.pause();
      seekTo(0);
    },
    seekTo,
    seekStep: (ms) => seekTo(playback.get().timeMs + ms),
    moveToCue(move) {
      const target = sessionTracks.cueTarget(move);
      if (target !== null) seekTo(target);
    },
    setSpeed,
    stepSpeed: (steps) => setSpeed(stepSpeed(speed.get(), steps)),
    async retry() {
      if (!failure.get()) return;
      retrying?.abort(new Superseded());
      retrying = new AbortController();
      const { signal } = retrying;
      try {
        await openWithNewEngine({ createEngine, file, signal }, swapIn);
      } catch (cause) {
        if (signal.aborted) return;
        if (!(cause instanceof VideoOpenError)) throw cause;
        reporter.report(PLAY_FAILED, cause);
      }
    },
    trackPlaces: sessionTracks.trackPlaces,
    popUp,
    close() {
      retrying?.abort(new Superseded());
      // Before the tracks: a Word that goes with its track plays the video on.
      popUp.abandon();
      sessionTracks.close();
      unfollow();
      unfollowSound();
      engine.close();
    },
  };
}
