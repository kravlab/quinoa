// What a muxer and a decoder must know of an encoded stream before its first frame.

/** The type of the part of an AV1 frame that describes the stream. */
const AV1_SEQUENCE_HEADER = 1;

/** The OpusHead of RFC 7845 for stereo sound, and where it has its pre-skip. */
const OPUS_HEAD_BYTES = 19;
const OPUS_PRE_SKIP_AT = 10;

/** The OpusHead of stereo sound, when the encoder gives none. */
function opusHead(sampleRate: number): Uint8Array<ArrayBuffer> {
  const head = new Uint8Array(OPUS_HEAD_BYTES);
  head.set(new TextEncoder().encode("OpusHead"));
  const view = new DataView(head.buffer);
  view.setUint8(8, 1);
  view.setUint8(9, 2);
  view.setUint32(12, sampleRate, true);
  return head;
}

/**
 * `head` with no pre-skip: a decoder would leave that sound out after every start,
 * also in the middle of the stream. The delay is taken off the timestamps instead
 * (see `delayOf` in `sound-delay.ts`); those of a file have it taken off already.
 */
export function withoutPreSkip(
  head: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
  const changed = head.slice();
  new DataView(changed.buffer).setUint16(OPUS_PRE_SKIP_AT, 0, true);
  return changed;
}

/** The sequence header of an AV1 keyframe, which the muxer wants up front. */
function av1SequenceHeader(
  frame: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
  let at = 0;
  /** The next byte; 0 behind the end. */
  const next = () => frame[at++] ?? 0;
  while (at < frame.length) {
    const start = at;
    const header = next();
    // An extension of one byte follows.
    if (header & 4) at += 1;
    let size = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = next();
      size |= (byte & 127) << shift;
      if (!(byte & 128)) break;
    }
    at += size;
    if (((header >> 3) & 15) === AV1_SEQUENCE_HEADER) {
      return frame.slice(start, at);
    }
  }
  throw new Error("The first AV1 frame has no sequence header.");
}

/** The bytes of a buffer that WebCodecs gives, as a copy. */
function bytesOf(source: AllowSharedBufferSource): Uint8Array<ArrayBuffer> {
  if (!ArrayBuffer.isView(source)) return new Uint8Array(source).slice();
  const { buffer, byteOffset, byteLength } = source;
  return new Uint8Array(buffer, byteOffset, byteLength).slice();
}

/**
 * The header of a stream in `codec`, FFmpeg's name: the description that came with the
 * first chunk, or one made from the rules of the codec; null when it needs none.
 */
export function streamHeader(
  codec: string,
  config: VideoDecoderConfig | AudioDecoderConfig,
  firstChunk: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> | null {
  const told = config.description ? bytesOf(config.description) : null;
  if (codec === "opus" && "sampleRate" in config) {
    return withoutPreSkip(told ?? opusHead(config.sampleRate));
  }
  if (!told && codec === "av1") return av1SequenceHeader(firstChunk);
  return told;
}
