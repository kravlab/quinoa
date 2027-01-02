// What the page and the conversion Worker tell each other (ADR 0005). Times are in
// seconds from the start of the video.
import type { AudioTrack } from "../../../core/audio/audio-track.ts";
import type { ErrorData } from "../error-data.ts";

/** What a fragment holds: one track each, for a SourceBuffer of its own. */
export type TrackKind = "video" | "audio";

/**
 * Seconds that the timestamps of all fragments are late by, which the page takes off
 * again: an encoder gives a little sound before the start, and a fragment holds no
 * timestamp below 0.
 */
export const TIMESTAMP_SHIFT = 1;

/** What the page tells the Worker. */
export type ConversionRequest =
  /**
   * Opens a file, once per Worker. Of the Audio tracks with the numbers in
   * `defaultAudio` the first one that can be converted is heard; without one, the
   * first of all.
   */
  | {
      readonly type: "open";
      readonly file: File;
      readonly defaultAudio: readonly number[];
    }
  /** Answers "ask-playable". */
  | {
      readonly type: "playable";
      readonly mimeType: string;
      readonly isPlayable: boolean;
    }
  /**
   * Converts from `from` on, in the place of the run before. All that comes of it
   * carries the number `run`.
   */
  | { readonly type: "convert"; readonly run: number; readonly from: number }
  /** Where playback stands, which limits how far ahead is converted. */
  | { readonly type: "position"; readonly time: number };

/** What the Worker found in the file. */
export interface OpenedFile {
  /** null when the file does not tell. */
  readonly duration: number | null;
  /** The types of the fragments; that of the sound is null when there is none. */
  readonly mimeTypes: {
    readonly video: string;
    readonly audio: string | null;
  };
  readonly audioTracks: readonly AudioTrack[];
  readonly heardAudio: number | null;
}

/** What the Worker tells the page. */
export type ConversionReply =
  /** Asks whether Media Source Extensions play this type, which only the page knows. */
  | { readonly type: "ask-playable"; readonly mimeType: string }
  | { readonly type: "opened"; readonly opened: OpenedFile }
  | {
      readonly type: "refused";
      readonly reason: "unreadable" | "unsupported";
      readonly error: ErrorData;
    }
  /** The next bytes of a track, which then reaches to `to`. */
  | {
      readonly type: "fragment";
      readonly run: number;
      readonly kind: TrackKind;
      readonly bytes: Uint8Array<ArrayBuffer>;
      readonly to: number;
      /** The times of the keyframes in it; of sound, of all its pieces. */
      readonly keyframes: readonly number[];
      /** Where it is to be put, in seconds, if its bytes do not tell. */
      readonly start: number | undefined;
    }
  /** All up to the end of the file has been given. */
  | { readonly type: "done"; readonly run: number }
  | { readonly type: "failed"; readonly run: number; readonly error: ErrorData }
  /** What nothing in the Worker caught; it is of no use any more. */
  | {
      readonly type: "crashed" | "uncaught";
      readonly error: ErrorData;
    };
