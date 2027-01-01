// THROWAWAY PROTOTYPE. What a muxer must know of a stream before its first frame.

const OBU_SEQUENCE_HEADER = 1;

/** The OpusHead of RFC 7845 for stereo sound, when the encoder gives none. */
function opusHead(sampleRate) {
  const head = new Uint8Array(19);
  head.set(new TextEncoder().encode("OpusHead"));
  const view = new DataView(head.buffer);
  view.setUint8(8, 1);
  view.setUint8(9, 2);
  view.setUint16(10, 312, true);
  view.setUint32(12, sampleRate, true);
  return head;
}

/** The sequence header of an AV1 key frame, which the muxer wants up front. */
function av1SequenceHeader(data) {
  let at = 0;
  while (at < data.length) {
    const start = at;
    const header = data[at++];
    if (header & 4) at++;
    let size = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = data[at++];
      size |= (byte & 127) << shift;
      if (!(byte & 128)) break;
    }
    at += size;
    if (((header >> 3) & 15) === OBU_SEQUENCE_HEADER) {
      return data.slice(start, at);
    }
  }
  throw new Error("No sequence header in the first AV1 frame");
}

/**
 * The header of a stream: the description that came with the first chunk, or
 * one made from the codec's rules; undefined when the codec needs none.
 */
export function streamHeader(codec, decoderConfig, firstChunk) {
  const { description, sampleRate } = decoderConfig;
  if (description) {
    return ArrayBuffer.isView(description)
      ? new Uint8Array(
          description.buffer,
          description.byteOffset,
          description.byteLength,
        )
      : new Uint8Array(description);
  }
  if (codec === "av1") return av1SequenceHeader(firstChunk);
  if (codec === "opus") return opusHead(sampleRate);
  return undefined;
}
