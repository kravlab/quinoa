// What picture and sound may be encoded to again, best first (D7).
import type { TrackKind } from "./conversion-messages.ts";

/** One codec to encode to. */
export interface Candidate<Config> {
  /** FFmpeg's name of the codec, for the muxer. */
  readonly codec: string;
  /** FFmpeg's name of the container of its fragments. */
  readonly container: "mp4" | "webm";
  /** What WebCodecs calls it, by profile; tried in turn. */
  readonly profiles: readonly string[];
  /** What its encoder is told besides. */
  readonly extra: Partial<Config>;
}

/** What the picture may be encoded to. */
export const VIDEO_CANDIDATES: readonly Candidate<VideoEncoderConfig>[] = [
  {
    codec: "h264",
    container: "mp4",
    profiles: ["avc1.640028", "avc1.4d0028", "avc1.42e028"],
    extra: { avc: { format: "avc" } },
  },
  { codec: "vp9", container: "mp4", profiles: ["vp09.00.40.08"], extra: {} },
  { codec: "vp8", container: "webm", profiles: ["vp8"], extra: {} },
  { codec: "av1", container: "mp4", profiles: ["av01.0.08M.08"], extra: {} },
];

/** What the sound may be encoded to. */
export const AUDIO_CANDIDATES: readonly Candidate<AudioEncoderConfig>[] = [
  {
    codec: "aac",
    container: "mp4",
    profiles: ["mp4a.40.2"],
    extra: { aac: { format: "aac" } },
  },
  { codec: "opus", container: "mp4", profiles: ["opus"], extra: {} },
];

/** Hardware of every codec first, then software; the last leaves it open. */
export const ACCELERATIONS: readonly HardwareAcceleration[] = [
  "prefer-hardware",
  "prefer-software",
  "no-preference",
];

/**
 * The type that Media Source Extensions are asked for. `codec` is null when the container
 * stands for one: Chromium does not know "audio/mpeg" with any.
 */
export const mimeTypeOf = (
  kind: TrackKind,
  container: string,
  codec: string | null,
): string =>
  codec === null
    ? `${kind}/${container}`
    : `${kind}/${container}; codecs="${codec}"`;
