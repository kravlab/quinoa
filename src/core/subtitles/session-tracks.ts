// The Subtitle tracks of one Playback session.
import { createValue, type Observable } from "../observable.ts";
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
  /** Closes both places for good. */
  close(): void;
}

/** The tracks of a session; none is loaded. */
export function createSessionTracks(
  dependencies: Omit<TrackPlaceDependencies, "encodingRequest">,
): SessionTracks {
  const encodingRequest = createValue<EncodingRequest | null>(null);
  const one = createTrackPlace(1, { ...dependencies, encodingRequest });
  const two = createTrackPlace(2, { ...dependencies, encodingRequest });
  return {
    tracks: { 1: one.track, 2: two.track },
    trackPlaces: { 1: one.controls, 2: two.controls },
    encodingRequest,
    close() {
      one.close();
      two.close();
    },
  };
}
