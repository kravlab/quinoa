// The engine seam of ARCH-9: what plays a video. core never assumes that it is a
// `<video>` element (SEAM-1).
import type { AudioTrack } from "./audio/audio-track.ts";
import type { OpenFailureReason } from "./codes.ts";
import type { PickedFile } from "./file-access.ts";
import type { Observable } from "./observable.ts";

/** What stopped an engine that had opened its video. */
export interface EngineError {
  readonly cause: unknown;
}

/** A size of a picture in pixels. */
export interface PictureSize {
  readonly width: number;
  readonly height: number;
}

/** What an engine reports about the video it plays. */
export interface Playback {
  readonly timeMs: number;
  /** null while it is not known, and for a video without an end. */
  readonly durationMs: number | null;
  readonly paused: boolean;
  /** Playback has reached the end and stopped there. */
  readonly ended: boolean;
  readonly error: EngineError | null;
  /**
   * The size the picture of the video is meant to be shown at (SUB-36); null
   * before a video has opened, and later while the video has no known picture
   * size. The same object while the size stays the same.
   */
  readonly pictureSize: PictureSize | null;
}

/** What an engine reports before it has opened its video. */
export const INITIAL_PLAYBACK: Playback = {
  timeMs: 0,
  durationMs: null,
  paused: true,
  ended: false,
  error: null,
  pictureSize: null,
};

/**
 * Where an engine shows its picture. Opaque to core: the UI passes its element
 * and the engine of platform knows what it is (ARCH-10).
 */
export type EngineContainer = object;

/** A text track inside the video file. */
export interface EmbeddedTextTrack {
  readonly id: string;
  readonly label: string;
  readonly language: string;
}

/**
 * Why a video did not open: one of the reasons the user is told (OPEN-7), or
 * "needs-decoder" when the browser cannot play the file, and the decoder that might
 * is absent or still downloading (ADR 0005).
 */
export type VideoOpenReason = OpenFailureReason | "needs-decoder";

/** A video that cannot be opened. */
export class VideoOpenError extends Error {
  readonly reason: VideoOpenReason;

  /** `options.cause` is what the platform reported; it only reaches the log. */
  constructor(reason: VideoOpenReason, options?: ErrorOptions) {
    super(`The video cannot be opened: ${reason}`, options);
    this.name = "VideoOpenError";
    this.reason = reason;
  }
}

/** Plays one video: each engine is opened once and then closed. */
export interface PlayerEngine {
  readonly playback: Observable<Playback>;
  /** A hint for choosing an engine; only `open` tells (OPEN-5). */
  canPlay(file: PickedFile): boolean;
  /**
   * Resolves once the metadata of the video is there, paused at 0 (OPEN-16).
   * Rejects with a VideoOpenError, or with `signal.reason` when the signal fires
   * before that (ARCH-23); a signal that fires later changes nothing. An engine
   * that knows of the decoder of old formats gives "needs-decoder" for a file that
   * only that decoder might play, while it is absent or downloading.
   */
  open(file: PickedFile, signal: AbortSignal): Promise<void>;
  /** Creates the engine's own surface in `container`, or moves it there. */
  showIn(container: EngineContainer): void;
  /**
   * Starts again from the beginning when the video has ended. Resolves once
   * playback has started, and also when there is nothing to do or a `pause` or
   * `close` came first. Rejects with the platform's reason when it refuses to
   * play, so that whoever asked learns of it and not only a global handler.
   */
  play(): Promise<void>;
  /** Stops the time where it is, until `play`. */
  pause(): void;
  /**
   * Moves to `ms` from the start and stays paused or playing. The caller keeps
   * `ms` between 0 and the duration. `playback` holds the new time, and `ended`
   * accordingly, as soon as this returns, before the picture is there: a next
   * step counts from it.
   */
  seekTo(ms: number): void;
  /** 1 is the normal speed. */
  setSpeed(speed: number): void;
  /** From 0 to 1. */
  setVolume(volume: number): void;
  /** Turns the sound off or on again; the volume set before is kept. */
  setMuted(muted: boolean): void;
  /**
   * The text tracks this engine can read from the open video; empty if it cannot
   * read any (ARCH-9).
   */
  embeddedTextTracks(): readonly EmbeddedTextTrack[];
  /**
   * The Audio tracks of the open video in the order of the file, also those that
   * cannot be played; empty before a video has opened and when the engine cannot
   * tell.
   */
  audioTracks(): readonly AudioTrack[];
  /** The number of the Audio track that is heard; null while none is known. */
  readonly currentAudioTrack: Observable<number | null>;
  /**
   * Lets the Audio track of this number be heard from the same position. The
   * position, the speed, the volume, mute and playing or paused stay. Until it
   * settles, `playback` reports no other position than that one, unless `seekTo`
   * moves it; `play`, `pause` and `seekTo` meanwhile are reported at once and hold
   * for its end.
   *
   * Resolves once the Audio track is in place, which is when `currentAudioTrack`
   * changes, and also when a newer switch or `close` came first: the last call
   * wins. Does nothing when this one is heard already, and after `close`. When the
   * platform then refuses to go on playing, the Audio track is in place and the
   * video paused.
   *
   * Rejects for a number that no Audio track has or whose Audio track cannot be
   * played, after an error of playback, and when the switch fails. The Audio track
   * heard before is back by then in the same state; when that fails as well,
   * `playback` has an error.
   */
  switchAudioTrack(number: number): Promise<void>;
  /** Stops, removes the surface and frees the file. May be called again. */
  close(): void;
}
