// The Subtitle tracks of one Playback session.
import type { Feedback } from "../feedback.ts";
import { createValue, read, type Observable } from "../observable.ts";
import type { CueMove } from "./cue-navigation.ts";
import type { SubtitleTrack } from "./subtitle-track.ts";
import type { TrackNumber } from "./track-number.ts";
import {
  createTrackPlace,
  type EncodingRequest,
  type TrackPlaceControls,
  type TrackPlaceDependencies,
} from "./track-place.ts";

/** The tracks as their Playback session sees them. */
export interface SessionTracks {
  /** null for a place with no file loaded into it. */
  readonly tracks: Readonly<
    Record<TrackNumber, Observable<SubtitleTrack | null>>
  >;
  /** Each place on its own: nothing done with one touches the other. */
  readonly trackPlaces: Readonly<Record<TrackNumber, TrackPlaceControls>>;
  /**
   * The Encoding item asked for last; null before the first request. Every
   * request is a new object, so that one repeated for a track is told again.
   */
  readonly encodingRequest: Observable<EncodingRequest | null>;
  /**
   * What was changed last, to show it (SUB-37); null before the first change.
   * Every message is a new object, so that an equal one is told again.
   */
  readonly feedback: Observable<Feedback | null>;
  /**
   * The video time a move of Cue navigation seeks to; null when it does nothing
   * (PLAY-7).
   */
  cueTarget(move: CueMove): number | null;
  /** Closes both places for good. */
  close(): void;
}

/** The tracks of a session; none is loaded. */
export function createSessionTracks(
  dependencies: Omit<TrackPlaceDependencies, "encodingRequest" | "feedback">,
): SessionTracks {
  const encodingRequest = createValue<EncodingRequest | null>(null);
  const feedback = createValue<Feedback | null>(null);
  const shared = { ...dependencies, encodingRequest, feedback };
  const one = createTrackPlace(1, shared);
  const two = createTrackPlace(2, shared);
  return {
    tracks: { 1: one.track, 2: two.track },
    trackPlaces: { 1: one.controls, 2: two.controls },
    encodingRequest,
    feedback,
    cueTarget(move) {
      // Track 2 is followed hidden or not.
      const first = read(one.track);
      return (first && read(first.visible) ? one : two).cueTarget(move);
    },
    close() {
      one.close();
      two.close();
    },
  };
}
