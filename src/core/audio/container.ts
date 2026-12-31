// What a module that reads the header of one container gives (ADR 0004).
import type { PickedFile } from "../file-access.ts";
import type { AudioTrackDescription } from "./audio-track.ts";

/** An Audio track as the header of the file has it. */
export interface HeaderAudioTrack extends AudioTrackDescription {
  /**
   * What a browser is asked whether it can decode it, as
   * `audio/mp4; codecs="mp4a.40.2"`; null when no type names the codec.
   */
  readonly mimeType: string | null;
}

/** Bytes of the file that a changed copy has instead; the length stays the same. */
export interface Replacement {
  readonly offset: number;
  readonly bytes: Uint8Array;
}

/** What Quinoa needs of the header of a video to list and choose its Audio tracks. */
export interface AudioHeader {
  /** In the order of the file. */
  readonly tracks: readonly HeaderAudioTrack[];
  /**
   * The number of the Audio track that Chromium plays from the untouched file,
   * when it can decode those with the numbers in `playable`. Null for none, and
   * when it is not known: an Audio track whose codec no type names stands before
   * the first playable one of those that Chromium picks from.
   */
  heardFirst(playable: ReadonlySet<number>): number | null;
  /**
   * What to replace so that Chromium plays the Audio track of this number, in
   * ascending order without overlaps. Nothing for a number of no Audio track.
   */
  replacementsFor(number: number): readonly Replacement[];
}

/**
 * `AudioHeader.heardFirst` among `candidates`, the Audio tracks that Chromium picks
 * from, in the order of the file.
 */
export function firstHeard(
  candidates: readonly HeaderAudioTrack[],
  playable: ReadonlySet<number>,
): number | null {
  // The browser cannot be asked about a codec without a type, so it may be the
  // one that is heard.
  const first = candidates.find(
    ({ number, mimeType }) => mimeType === null || playable.has(number),
  );
  return first && playable.has(first.number) ? first.number : null;
}

/** One container format. */
export interface Container {
  /** Whether a file that starts with these bytes is of this format. */
  recognizes(start: Uint8Array): boolean;
  /** Reads the header of a file that `recognizes` accepted. */
  read(file: PickedFile): Promise<AudioHeader>;
}
