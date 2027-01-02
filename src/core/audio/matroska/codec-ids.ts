// The codecs by the ids of Matroska, "A_AC3" for one (RFC 9559).
import { audioSpecificConfig } from "../audio-specific-config.ts";
import { aac, CODECS, unknownCodec, type AudioCodec } from "../codecs.ts";
import { numberIn } from "../../containers/header-reading.ts";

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

/** The format numbers of AAC; which type of AAC it is, they do not tell. */
const AAC_FORMATS = [0x00ff, 0x1600, 0x1610, 0x4143, 0x706d, 0xa106];

/**
 * The codecs by the format numbers of Windows, as ff_codec_wav_tags in
 * libavformat/riff.c of FFmpeg has them. 0x2000 stands for E-AC-3 there too, which
 * has no number of its own. 0x704F of Opus is left out, because Chromium does not
 * play Opus in "A_MS/ACM", although canPlayType says that it plays Opus.
 */
const BY_FORMAT = new Map<number, AudioCodec>([
  [0x0001, CODECS.pcm],
  [0x0003, CODECS.pcm],
  [0x0050, CODECS.mp2],
  [0x0055, CODECS.mp3],
  [0x2000, CODECS.ac3],
  [0x2001, CODECS.dts],
  [0x566f, CODECS.vorbis],
  [0xf1ac, CODECS.flac],
  ...AAC_FORMATS.map((format) => [format, aac()] as const),
]);

/**
 * The codec of "A_MS/ACM", whose CodecPrivate is a WAVEFORMATEX: it starts with the
 * number of the format in two bytes, the low one first.
 */
function acmCodec(privateData: Uint8Array | null): AudioCodec | undefined {
  if (!privateData || privateData.length < 2) return undefined;
  return BY_FORMAT.get(numberIn([privateData[1]!, privateData[0]!]));
}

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
  const known =
    id === "A_MS/ACM"
      ? acmCodec(privateData)
      : BY_ID.find(([start]) => isKindOf(id, start))?.[1];
  return known ?? unknownCodec(id);
}
