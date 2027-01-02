// The units that H.264 and HEVC are made of, in both of the ways they are stored: each
// behind a start code (Annex B), or behind its length, with a header (avcC, hvcC).

/** The number of the unit type of an H.264 one that holds the sequence header. */
export const H264_SEQUENCE_HEADER = 7;

/** As `H264_SEQUENCE_HEADER`, for HEVC. */
export const HEVC_SEQUENCE_HEADER = 33;

/** The place behind the next start code from `from` on; null when none comes. */
function behindStartCode(data: Uint8Array, from: number): number | null {
  for (let at = from; at + 2 < data.length; at += 1) {
    if (data[at] === 0 && data[at + 1] === 0 && data[at + 2] === 1) {
      return at + 3;
    }
  }
  return null;
}

/** The units of `data` behind start codes, up to the end of the one that follows. */
function* unitsByStartCode(data: Uint8Array): Generator<Uint8Array> {
  let start = behindStartCode(data, 0);
  while (start !== null) {
    const next = behindStartCode(data, start);
    yield data.subarray(start, next === null ? undefined : next - 3);
    start = next;
  }
}

/** The units of `data` behind a length of `lengthSize` bytes each. */
function* unitsByLength(
  data: Uint8Array,
  lengthSize: number,
): Generator<Uint8Array> {
  let at = 0;
  while (at + lengthSize < data.length) {
    const start = at + lengthSize;
    const length = data
      .subarray(at, start)
      .reduce((value, byte) => value * 256 + byte, 0);
    at = start + length;
    yield data.subarray(start, at);
  }
}

/** Whether a header of H.264 is an avcC, as its packets then have lengths. */
export const isAvcC = (header: Uint8Array): boolean => header[0] === 1;

/** The units of a packet of H.264 with this header. */
export function unitsOfH264(
  data: Uint8Array,
  header: Uint8Array,
): Generator<Uint8Array> {
  // The fifth byte ends with the size of the lengths.
  return isAvcC(header)
    ? unitsByLength(data, ((header[4] ?? 3) & 3) + 1)
    : unitsByStartCode(data);
}

/** The sequence header in the header of an H.264 stream; null when it has none. */
export function h264SequenceHeader(header: Uint8Array): Uint8Array | null {
  // An avcC has a count and a length of two bytes before the first one.
  if (isAvcC(header)) return header.length > 8 ? header.subarray(8) : null;
  for (const unit of unitsByStartCode(header)) {
    if (((unit[0] ?? 0) & 31) === H264_SEQUENCE_HEADER) return unit;
  }
  return null;
}

/** As `h264SequenceHeader`, for HEVC behind start codes. */
export function hevcSequenceHeader(header: Uint8Array): Uint8Array | null {
  for (const unit of unitsByStartCode(header)) {
    if ((unit[0] ?? 0) >> 1 === HEVC_SEQUENCE_HEADER) return unit;
  }
  return null;
}

/** The bytes of a unit without those that keep a start code out of it. */
export function unescaped(unit: Uint8Array): Uint8Array {
  let zeros = 0;
  return unit.filter((byte) => {
    const isEscape = zeros >= 2 && byte === 3;
    zeros = byte === 0 ? zeros + 1 : 0;
    return !isEscape;
  });
}
