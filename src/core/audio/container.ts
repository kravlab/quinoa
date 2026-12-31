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
   * when it can decode those with the numbers in `playable`; null for none.
   */
  heardFirst(playable: ReadonlySet<number>): number | null;
  /**
   * What to replace so that Chromium plays the Audio track of this number, in
   * ascending order without overlaps. Nothing for a number that no track has.
   */
  replacementsFor(number: number): readonly Replacement[];
}

/** One container format. */
export interface Container {
  /** Whether a file that starts with these bytes is of this format. */
  recognizes(start: Uint8Array): boolean;
  /** Reads the header of a file that `recognizes` accepted. */
  read(file: PickedFile): Promise<AudioHeader>;
}
