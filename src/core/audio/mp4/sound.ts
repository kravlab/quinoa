import type { AudioCodec } from "../codecs.ts";

/** What a part of a sample description tells about the sound of an Audio track. */
export interface Sound {
  readonly codec: AudioCodec;
  /** Null when the file does not tell. */
  readonly channels: number | null;
}
