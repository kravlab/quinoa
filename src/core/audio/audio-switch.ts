// Putting an Audio track in place in an engine that has opened its video.
import type { Report } from "../codes.ts";
import type { PlayerEngine } from "../player-engine.ts";
import { audioTrackName, type AudioTrack } from "./audio-track.ts";

/** A switch to an Audio track that has ended. */
export interface AudioSwitch {
  readonly track: AudioTrack;
  /** Why it is not in place; null when it is. */
  readonly failure: { readonly cause: unknown } | null;
}

/** What is reported when `track` could not be put in place. */
export const audioTrackFailed = (track: AudioTrack): Report => ({
  code: "play.audio-track-failed",
  params: audioTrackName(track),
});

/** Has `engine` switch to `track`; a failure is told, and never rejects. */
export const switchTo = (
  engine: PlayerEngine,
  track: AudioTrack,
): Promise<AudioSwitch> =>
  engine.switchAudioTrack(track.number).then(
    () => ({ track, failure: null }),
    (cause: unknown) => ({ track, failure: { cause } }),
  );
