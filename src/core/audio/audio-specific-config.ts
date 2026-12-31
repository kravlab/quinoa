// The AudioSpecificConfig of an AAC Audio track (ISO/IEC 14496-3), which MKV
// has as CodecPrivate and MP4 inside of its esds box.

/** What the start of an AudioSpecificConfig tells. */
export interface AudioSpecificConfig {
  /** The N of "mp4a.40.N": 2 for AAC-LC, 5 for HE-AAC. */
  readonly objectType: number;
  /** Null when only the sound itself tells. */
  readonly channels: number | null;
}

/**
 * How many channels each channel configuration stands for; null for the one that
 * leaves it to the sound and for those that are reserved.
 */
const CHANNELS: readonly (number | null)[] = [
  ...[null, 1, 2, 3, 4, 5, 6, 8],
  ...[null, null, null, 7, 8, 24, 8, null],
];

/** The type that says that the real one follows. */
const LONGER_TYPE = 31;

/** The index that says that the sample rate itself follows. */
const OTHER_RATE = 15;

/** Reads the start of an AudioSpecificConfig; null when it is cut off before its end. */
export function audioSpecificConfig(
  bytes: Uint8Array,
): AudioSpecificConfig | null {
  let at = 0;
  /** The number in the next `count` bits. */
  const next = (count: number) => {
    let value = 0;
    for (const end = at + count; at < end; at += 1) {
      const byte = bytes[Math.floor(at / 8)] ?? 0;
      const bit = (byte >> (7 - (at % 8))) & 1;
      value = value * 2 + bit;
    }
    return value;
  };
  const type = next(5);
  const objectType = type === LONGER_TYPE ? 32 + next(6) : type;
  if (next(4) === OTHER_RATE) next(24);
  const channels = CHANNELS[next(4)]!;
  // Past the end were only zeros.
  return at <= bytes.length * 8 ? { objectType, channels } : null;
}
