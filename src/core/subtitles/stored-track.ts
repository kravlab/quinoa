// A Subtitle track as a Video state holds it, and the way back from there to a
// loaded one (STORE-4, STORE-7).
import { read, type Observable } from "../observable.ts";
import type { Playback } from "../player-engine.ts";
import { decodeSubtitles, type SubtitleDecoding } from "./decoding.ts";
import { formatOf } from "./formats.ts";
import { readSource, type TrackSource } from "./reading.ts";
import {
  createSubtitleTrack,
  type SubtitleTrackController,
} from "./subtitle-track.ts";
import type { TrackNumber } from "./track-number.ts";
import type { TrackState } from "./track-state.ts";

/** The track in a place, with what it is made of, which the UI does not see. */
export interface LoadedTrack {
  readonly source: TrackSource;
  readonly controller: SubtitleTrackController;
}

/**
 * What a Video state holds of the track as it is now (STORE-4). The bytes are
 * the array of the source, not a copy: the repositories copy what they keep.
 */
export function stateOf({ source, controller }: LoadedTrack): TrackState {
  const { fileName, bytes, format } = source;
  const { frameRates, offsetMs, fontSizePercent, encoding, visible } =
    controller.track;
  const chosen = read(encoding);
  return {
    fileName,
    bytes,
    format: format.id,
    frameRates: read(frameRates),
    offsetMs: read(offsetMs),
    fontSizePercent: read(fontSizePercent),
    // An automatic choice is not kept: it is made again (SUB-5).
    encoding: chosen.chosenBy === "manual" ? chosen.encoding : null,
    visible: read(visible),
  };
}

/** Whether the track is made of exactly these bytes, whatever its name. */
export const isMadeOf = ({ source }: LoadedTrack, bytes: Uint8Array) =>
  source.bytes.length === bytes.length &&
  source.bytes.every((byte, index) => byte === bytes[index]);

/**
 * The track of `state`, built for the place `track` from the stored bytes, as
 * no parsed model is kept (SUB-11). What is wrong with its text is only on the
 * track, for the inline marks: nothing is reported (STORE-8).
 */
export function restoreTrack(
  { bytes, format, encoding, ...kept }: TrackState,
  {
    track,
    subtitleDecoding,
    playback,
  }: {
    track: TrackNumber;
    subtitleDecoding: SubtitleDecoding;
    playback: Observable<Playback>;
  },
): LoadedTrack {
  const { fileName } = kept;
  const source = { track, fileName, bytes, format: formatOf(format) };
  // Without one chosen by hand, the automatic choice is made again (SUB-5).
  const reading = readSource(
    source,
    decodeSubtitles(bytes, subtitleDecoding, encoding ?? undefined),
  );
  // The rest of the state is what the track starts with.
  const controller = createSubtitleTrack({ ...kept, reading, playback });
  return { source, controller };
}
