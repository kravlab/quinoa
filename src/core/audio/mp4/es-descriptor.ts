// The `esds` box of an `mp4a` sample description: descriptors inside each other
// (ISO/IEC 14496-1), each a tag, a size of up to four bytes and the content.
import { audioSpecificConfig } from "../audio-specific-config.ts";
import { aac, CODECS, unknownCodec, type AudioCodec } from "../codecs.ts";
import type { Sound } from "./sound.ts";

/** The tags of the descriptors on the way to the AudioSpecificConfig. */
const TAG = { stream: 3, decoder: 4, config: 5 } as const;

/** The object types of AAC: that of MPEG-4 and the three of MPEG-2. */
const AAC_TYPES = [0x40, 0x66, 0x67, 0x68];

/** The other known object types. */
const BY_OBJECT_TYPE = new Map<number, AudioCodec>([
  [0x69, CODECS.mp3],
  [0x6b, CODECS.mp3],
  [0xa5, CODECS.ac3],
  [0xa6, CODECS.eac3],
  [0xa9, CODECS.dts],
]);

/** The version and the flags in front of the first descriptor. */
const VERSION_BYTES = 4;

/** The flags of a stream, which announce fields in front of its descriptors. */
const FLAG = { dependsOn: 0x80, url: 0x40, clock: 0x20 } as const;

/** The bytes of a decoder descriptor in front of the one with the config. */
const DECODER_BYTES = 13;

/** The most bytes of a size, and the bit of a byte that says that another follows. */
const MAX_SIZE_BYTES = 4;
const MORE = 0x80;

/** The content of the descriptor that `bytes` start with; null for one of another tag. */
function contentOf(bytes: Uint8Array, tag: number): Uint8Array | null {
  if (bytes[0] !== tag) return null;
  let size = 0;
  for (let at = 1; at <= MAX_SIZE_BYTES; at += 1) {
    const byte = bytes[at] ?? 0;
    size = size * 0x80 + (byte & 0x7f);
    if ((byte & MORE) === 0) return bytes.subarray(at + 1, at + 1 + size);
  }
  return null;
}

/** The descriptors in a stream descriptor: what is behind its id, flags and fields. */
function descriptorsIn(stream: Uint8Array): Uint8Array {
  const flags = stream[2] ?? 0;
  let at = 3;
  if (flags & FLAG.dependsOn) at += 2;
  // A URL has its length in front of it.
  if (flags & FLAG.url) at += 1 + (stream[at] ?? 0);
  if (flags & FLAG.clock) at += 2;
  return stream.subarray(at);
}

/** What the content of an `esds` box tells; null when it is damaged. */
export function elementaryStream(bytes: Uint8Array): Sound | null {
  const stream = contentOf(bytes.subarray(VERSION_BYTES), TAG.stream);
  const decoder = stream && contentOf(descriptorsIn(stream), TAG.decoder);
  const objectType = decoder?.[0];
  if (!decoder || objectType === undefined) return null;
  if (!AAC_TYPES.includes(objectType)) {
    const codec = BY_OBJECT_TYPE.get(objectType) ?? unknownCodec("mp4a");
    return { codec, channels: null };
  }
  const told = contentOf(decoder.subarray(DECODER_BYTES), TAG.config);
  const config = told && audioSpecificConfig(told);
  return {
    codec: aac(config?.objectType),
    channels: config?.channels ?? null,
  };
}
