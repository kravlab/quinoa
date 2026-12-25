// What a Playback session is to those who use it: the UI, the commands and the
// player. `createPlaybackSession` makes one.
import type { Report } from "./codes.ts";
import type { Observable } from "./observable.ts";
import type { EngineContainer, Playback } from "./player-engine.ts";
import type { SessionSaver } from "./session-saver.ts";
import type { Speed } from "./speed.ts";
import type { CueMove } from "./subtitles/cue-navigation.ts";
import type { SessionTracks } from "./subtitles/session-tracks.ts";
import type { PopUpControls, PopUpController } from "./translation/pop-up.ts";

/** Why the video of a Playback session stopped working (PLAY-19). */
export type PlaybackFailure = Extract<Report, { code: "play.failed" }>;

/**
 * The Playback session as the UI sees it. What changes playback is missing here:
 * that goes through the commands (ARCH-7).
 */
export interface PlaybackSession {
  readonly fileName: string;
  /** After a failure it holds the position that Retry reopens at (PLAY-24). */
  readonly playback: Observable<Playback>;
  /** A video without a Video state starts at 1 (PLAY-20). */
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
  /**
   * Writes the Video state now, before the page may end (STORE-11). Resolves
   * once the write has settled, also when it has failed; it never rejects.
   */
  save: SessionSaver["save"];
  /** What can be done with each Subtitle track; nothing once it is closed. */
  readonly trackPlaces: SessionTracks["trackPlaces"];
  readonly popUp: PopUpControls;
}

/** A Playback session as the player, which owns it, sees it. */
export interface PlaybackSessionController extends PlaybackSessionControls {
  readonly session: PlaybackSession;
  /** Loads the SRT file picked with the video as Track 1 (OPEN-3, STORE-9). */
  loadWithVideo: SessionTracks["loadWithVideo"];
  /** Saves the session for the last time, ends it and frees its file. */
  close(): void;
}
