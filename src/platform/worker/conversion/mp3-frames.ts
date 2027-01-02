// The frames of MP3 (MPEG-1, 2 and 2.5 Layer III), as far as they can be handed on without
// decoding them: ISO/IEC 11172-3, 2.4.1.3 and ISO/IEC 13818-3.

/** What the four bytes at the start of a frame tell. */
export interface Mp3Header {
  /** The length of the whole frame. */
  readonly bytes: number;
  /** How long it is heard. */
  readonly seconds: number;
  /** Samples a second. */
  readonly sampleRate: number;
}

/** Bytes of a header. */
export const MP3_HEADER = 4;

/** The bit rates of MPEG-1 in kbit/s by their number; 0 is one that is not told. */
const RATES_1 = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
];

/** As `RATES_1`, of MPEG-2 and 2.5. */
const RATES_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

/** The sample rates of MPEG-1 by their number. */
const SAMPLE_RATES = [44_100, 48_000, 32_000];

/** By the number of the version: by how much its sample rates are lower. */
const LOWER_BY = [4, null, 2, 1];

/** The bits that every frame of Layer III begins with, and where they are. */
const MARK = 0xffe2;
const MARK_BITS = 0xffe6;

/** What the frame at `at` tells of itself; null when none of MP3 begins there. */
export function headerOf(data: Uint8Array, at: number): Mp3Header | null {
  if (at + MP3_HEADER > data.length) return null;
  const start = data[at]! * 256 + data[at + 1]!;
  if ((start & MARK_BITS) !== MARK) return null;
  const lowerBy = LOWER_BY[(start >> 3) & 3];
  const third = data[at + 2]!;
  const rate = SAMPLE_RATES[(third >> 2) & 3];
  const kbits = (lowerBy === 1 ? RATES_1 : RATES_2)[third >> 4];
  if (!lowerBy || !rate || !kbits) return null;
  const sampleRate = rate / lowerBy;
  const samples = lowerBy === 1 ? 1152 : 576;
  const padding = (third >> 1) & 1;
  return {
    bytes: Math.floor(((samples / 8) * 1000 * kbits) / sampleRate) + padding,
    seconds: samples / sampleRate,
    sampleRate,
  };
}

/** What a packet of a file holds. */
export interface Mp3Packet {
  /** The whole frames, each of which shares the bytes of the packet. */
  readonly frames: readonly Uint8Array<ArrayBuffer>[];
  /** There is a part of a lost frame before them. */
  readonly lostBefore: boolean;
  /** The frame behind them is lost. */
  readonly lostBehind: boolean;
}

/** The whole frames from `start` on, one right behind the other, and where they end. */
function framesFrom(data: Uint8Array<ArrayBuffer>, start: number) {
  const frames: Uint8Array<ArrayBuffer>[] = [];
  let end = start;
  for (;;) {
    const header = headerOf(data, end);
    if (!header || end + header.bytes > data.length) return { frames, end };
    frames.push(data.subarray(end, end + header.bytes));
    end += header.bytes;
  }
}

/**
 * Finds the frames in a packet. Behind a seek or a damage FFmpeg puts what is left of the
 * frame before in front of one, and the last packet of a file may be cut off.
 */
export function framesIn(data: Uint8Array<ArrayBuffer>): Mp3Packet {
  for (let start = 0; start < data.length; start += 1) {
    const { frames, end } = framesFrom(data, start);
    // Junk may look like a header, but then its frame does not end with the packet.
    if (frames.length === 0 || end < data.length) continue;
    return { frames, lostBefore: start > 0, lostBehind: false };
  }
  const { frames, end } = framesFrom(data, 0);
  const isCutOff = frames.length === 0 || headerOf(data, end) !== null;
  return { frames, lostBefore: false, lostBehind: isCutOff };
}

/** The bit of the second byte that tells that no checksum follows the header. */
const NO_CHECKSUM = 1;

/** The bits of the third byte that tell the sample rate. */
const SAMPLE_RATE_BITS = 0x0c;

/** How many bit rates a header can tell. */
const BIT_RATES = 14;

/** The bit of the third byte that makes a frame longer by one byte. */
const PADDED = 2;

/**
 * The header of the shortest frame for the stream of `frame` that has as many `bytes`,
 * without a checksum; null when none is that long.
 */
export function headerFor(
  frame: Uint8Array,
  bytes: number,
): Uint8Array<ArrayBuffer> | null {
  const header = Uint8Array.from(frame.subarray(0, MP3_HEADER));
  header[1]! |= NO_CHECKSUM;
  const sampleRate = header[2]! & SAMPLE_RATE_BITS;
  for (const padded of [0, PADDED]) {
    for (let rate = 1; rate <= BIT_RATES; rate += 1) {
      header[2] = sampleRate | (rate << 4) | padded;
      if (headerOf(header, 0)!.bytes >= bytes) return header;
    }
  }
  return null;
}

/**
 * A frame without any sound for the stream of `frame`, of which the header is enough: as
 * short as they get, and zeros behind the header, which say that no frequency is there.
 */
export function silentFrame(frame: Uint8Array): Uint8Array<ArrayBuffer> {
  const header = headerFor(frame, 0)!;
  const silence = new Uint8Array(headerOf(header, 0)!.bytes);
  silence.set(header);
  return silence;
}

/** Bytes of the checksum that may follow the header. */
const CHECKSUM = 2;

/** The version in the second byte, and the one of MPEG-1. */
const VERSION_BITS = 0x18;
const MPEG_1 = 0x18;

/** What the upper two bits of the last byte of a header tell of a single channel. */
const MONO = 3;

/** Where the sound of a frame is. */
export interface Mp3Layout {
  /** Where its side information starts, which tells how to read its main data. */
  readonly side: number;
  /** Where the main data in this frame starts, which goes on to the end of it. */
  readonly main: number;
  /** Bytes before that, of the main data in earlier frames, where its own begins. */
  readonly back: number;
  /** Bytes of its own main data. */
  readonly length: number;
}

/** Whether `frame` is one of MPEG-1. */
const isMpeg1 = (frame: Uint8Array) => (frame[1]! & VERSION_BITS) === MPEG_1;

/** What the version and the channels of a frame say about its side information. */
function sideOf(frame: Uint8Array) {
  const isMono = frame[3]! >> 6 === MONO;
  // `lengths`: the first bits that tell how long a part of the main data is, each of
  // which has 12 bits. There is one for each channel, in MPEG-1 twice.
  if (isMpeg1(frame)) {
    return isMono
      ? { bytes: 17, lengths: [18, 77] }
      : { bytes: 32, lengths: [20, 79, 138, 197] };
  }
  return isMono ? { bytes: 9, lengths: [9] } : { bytes: 17, lengths: [10, 73] };
}

/** Where the sound of `frame` is. */
export function layoutOf(frame: Uint8Array): Mp3Layout {
  const side = MP3_HEADER + ((frame[1]! & NO_CHECKSUM) === 0 ? CHECKSUM : 0);
  const { bytes, lengths } = sideOf(frame);
  /** The 12 bits from bit `at` of the side information on. */
  const twelve = (at: number) => {
    const start = side + (at >> 3);
    const word =
      (frame[start]! << 16) | (frame[start + 1]! << 8) | frame[start + 2]!;
    return (word >> (12 - (at & 7))) & 0xfff;
  };
  const first = frame[side]!;
  return {
    side,
    main: side + bytes,
    back: isMpeg1(frame) ? first * 2 + (frame[side + 1]! >> 7) : first,
    length: Math.ceil(lengths.reduce((sum, at) => sum + twelve(at), 0) / 8),
  };
}

/** The furthest that the main data of a frame like `frame` can begin before it. */
export const mostBack = (frame: Uint8Array): number =>
  isMpeg1(frame) ? 511 : 255;

/** Has `frame`, which has no checksum, tell that its main data begins `back` before. */
export function setBack(frame: Uint8Array, back: number): void {
  if (!isMpeg1(frame)) {
    frame[MP3_HEADER] = back;
    return;
  }
  frame[MP3_HEADER] = back >> 1;
  frame[MP3_HEADER + 1] = (frame[MP3_HEADER + 1]! & 0x7f) | ((back & 1) << 7);
}

/**
 * The start of `frame` up to its main data, without a checksum, which would not fit any
 * more when that has another place.
 */
export function startOf(frame: Uint8Array): Uint8Array<ArrayBuffer> {
  const { side, main } = layoutOf(frame);
  const start = new Uint8Array(MP3_HEADER + main - side);
  start.set(frame.subarray(0, MP3_HEADER));
  start[1]! |= NO_CHECKSUM;
  start.set(frame.subarray(side, main), MP3_HEADER);
  return start;
}

/** As `startOf`, of a frame like `frame` that has no sound. */
export const silentStart = (frame: Uint8Array): Uint8Array<ArrayBuffer> =>
  startOf(frame).fill(0, MP3_HEADER);

/** What a frame begins with behind its side information when it holds no sound. */
const NOTES = ["Xing", "Info"];

/**
 * Whether `frame` tells of the file instead of holding a sound, as some encoders write it
 * in front. Chromium leaves such a one out, and all others would come too early.
 */
export function isNote(frame: Uint8Array): boolean {
  // Whether there is a checksum does not move it.
  const start = MP3_HEADER + sideOf(frame).bytes;
  return NOTES.includes(
    String.fromCharCode(...frame.subarray(start, start + 4)),
  );
}
