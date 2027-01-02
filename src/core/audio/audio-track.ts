// What Quinoa knows about an Audio track of a video.

/** What a file says about one of its Audio tracks. */
export interface AudioTrackDescription {
  /** Its place among the Audio tracks of the file, counted from 1. */
  readonly number: number;
  /** In the canonical form of BCP 47, as "en" or "pt-BR"; null when none is told. */
  readonly language: string | null;
  /** Without spaces around it, and never empty; null when there is none. */
  readonly name: string | null;
  /** The usual short name, as "AAC" or "AC-3", or the id the file has for an unknown one. */
  readonly codec: string;
  /** Null when the file does not tell. */
  readonly channels: number | null;
  /** Whether the file marks it as default; in an MP4 this is the "enabled" flag. */
  readonly isDefault: boolean;
}

/** An Audio track of an open video. */
export interface AudioTrack extends AudioTrackDescription {
  /** Whether the browser can decode it. */
  readonly playable: boolean;
}

/** What an Audio track is called by, which core tells in codes and feedback. */
export type AudioTrackName = Pick<
  AudioTrackDescription,
  "number" | "language" | "name"
>;

/** No more than that of `track`. */
export const audioTrackName = ({
  number,
  language,
  name,
}: AudioTrackName): AudioTrackName => ({ number, language, name });

/** Whether a video with these Audio tracks has sound, but none that can be played. */
export const isSilent = (
  tracks: readonly Pick<AudioTrack, "playable">[],
): boolean => tracks.length > 0 && tracks.every(({ playable }) => !playable);
