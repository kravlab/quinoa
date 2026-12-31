// The codecs by the ids of Matroska, "A_AC3" for one (RFC 9559).
import { audioSpecificConfig } from "../audio-specific-config.ts";
import { aac, CODECS, unknownCodec, type AudioCodec } from "../codecs.ts";

/** The known ids. A longer one names a variant after a slash, as "A_AC3/BSID9". */
const BY_ID: readonly (readonly [string, AudioCodec])[] = [
  ["A_MPEG/L3", CODECS.mp3],
  ["A_MPEG/L2", CODECS.mp2],
  ["A_AC3", CODECS.ac3],
  ["A_EAC3", CODECS.eac3],
  ["A_DTS", CODECS.dts],
  ["A_TRUEHD", CODECS.trueHd],
  ["A_OPUS", CODECS.opus],
  ["A_VORBIS", CODECS.vorbis],
  ["A_FLAC", CODECS.flac],
  ["A_ALAC", CODECS.alac],
  ["A_PCM", CODECS.pcm],
];

/** Whether `id` is `start` or a variant of it. */
const isKindOf = (id: string, start: string) =>
  `${id}/`.startsWith(`${start}/`);

/**
 * The codec that the CodecID element names; `privateData` is what CodecPrivate
 * holds, or null without one.
 */
export function codecOf(
  id: string,
  privateData: Uint8Array | null,
): AudioCodec {
  if (isKindOf(id, "A_AAC")) {
    const config = privateData && audioSpecificConfig(privateData);
    return aac(config?.objectType);
  }
  const known = BY_ID.find(([start]) => isKindOf(id, start));
  return known ? known[1] : unknownCodec(id);
}
