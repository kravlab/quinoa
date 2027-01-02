// What is known of the packets of a sound without decoding them: how long they are heard,
// and one that is silent, for a hole in the file. A browser waits at a hole, or plays what
// comes after it too early.
import { BitReader, BitWriter } from "./bit-reader.ts";
import { framesIn, headerOf, silentFrame, silentStart } from "./mp3-frames.ts";
import { Mp3Reservoir } from "./mp3-reservoir.ts";

/** What fills a hole. */
export interface Silence {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly seconds: number;
}

/** The packets of one sound. */
export interface SoundPieces {
  /**
   * The next packet of the file as its writer gets it: without what its container has put
   * around it, and with what it needs of those before.
   */
  next(data: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>;
  /** Tells that the next packet does not follow on the last one. */
  cut(): void;
  /** Exactly how long a packet is heard, in seconds; null when only the file tells. */
  secondsOf(data: Uint8Array<ArrayBuffer>): number | null;
  /** null for a codec that none is known of. */
  readonly silence: Silence | null;
}

/** Samples in a packet of AAC. */
const AAC_SAMPLES = 1024;

/** The sample rates of AAC by their number in its header. */
const AAC_RATES = [
  ...[96_000, 88_200, 64_000, 48_000, 44_100, 32_000, 24_000],
  ...[22_050, 16_000, 12_000, 11_025, 8_000, 7_350],
];

/** The kinds of parts that a packet of AAC has, by their numbers. */
const ONE = 0;
const PAIR = 1;
const LOW = 3;
const AAC_END = 7;

/** The parts for the channels of AAC by their number in its header. */
const AAC_PARTS: readonly (readonly number[])[] = [
  [],
  [ONE],
  [PAIR],
  [ONE, PAIR],
  [ONE, PAIR, ONE],
  [ONE, PAIR, PAIR],
  [ONE, PAIR, PAIR, LOW],
  [ONE, PAIR, PAIR, PAIR, LOW],
];

/** A packet of AAC in which no channel has any frequency (ISO/IEC 14496-3, 4.4.2). */
function silentAac(parts: readonly number[]): Uint8Array<ArrayBuffer> {
  const packet = new BitWriter();
  /** One long window without a band in it. */
  const addWindow = () => packet.add(0, 11);
  parts.forEach((kind, at) => {
    // The parts of a kind are told apart by their number.
    const number = parts.slice(0, at).filter((other) => other === kind).length;
    packet.add(kind, 3).add(number, 4);
    if (kind === PAIR) {
      // Both have the same window, and nothing in common otherwise.
      packet.add(1, 1);
      addWindow();
      packet.add(0, 2);
    }
    for (let channel = kind === PAIR ? 2 : 1; channel > 0; channel -= 1) {
      packet.add(0, 8);
      if (kind !== PAIR) addWindow();
      // No pulses, no shaping of the noise, no control of the gain.
      packet.add(0, 3);
    }
  });
  return packet.add(AAC_END, 3).bytes();
}

/** The packets of AAC with this header. */
function aacPieces(header: Uint8Array): SoundPieces {
  const config = new BitReader(header);
  config.bits(5);
  const rate = AAC_RATES[config.bits(4)];
  const parts = AAC_PARTS[config.bits(4)] ?? [];
  if (rate === undefined) return UNKNOWN;
  const seconds = AAC_SAMPLES / rate;
  const silence = parts.length > 0 && { data: silentAac(parts), seconds };
  return {
    ...UNKNOWN,
    next: withoutAdts,
    secondsOf: () => seconds,
    silence: silence || null,
  };
}

/** A packet of AAC without the ADTS header that it has in a transport stream. */
function withoutAdts(data: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const [first = 0, second = 0] = data;
  // No packet without one begins with these bits, as they say that it is over.
  if (first !== 0xff || (second & 0xf0) !== 0xf0) return data;
  // The last bit tells that no checksum of two bytes follows.
  return data.subarray((second & 1) === 1 ? 7 : 9);
}

/** Milliseconds of a frame of Opus by the lower bits of its mode (RFC 6716, 3.1). */
const OPUS_SPEECH_MS = [10, 20, 40, 60];
const OPUS_MIXED_MS = [10, 20];
const OPUS_MUSIC_MS = [2.5, 5, 10, 20];

/** Seconds that a packet of Opus is heard, as its first two bytes tell. */
function secondsOfOpus([first = 0, second = 0]: Uint8Array): number {
  const mode = first >> 3;
  const length =
    mode < 12
      ? OPUS_SPEECH_MS[mode & 3]!
      : mode < 16
        ? OPUS_MIXED_MS[mode & 1]!
        : OPUS_MUSIC_MS[mode & 3]!;
  const frames = [1, 2, 2, second & 63][first & 3]!;
  return (length * frames) / 1000;
}

/** A packet of Opus with one frame of 20 ms and nothing in it, as in a pause. */
const OPUS_SILENCE: Silence = { data: Uint8Array.of(0xfc), seconds: 0.02 };

/** Where the header of Opus says how its channels are spread over several streams. */
const OPUS_FAMILY_AT = 18;

/** The packets of Opus with this header. */
function opusPieces(header: Uint8Array): SoundPieces {
  const isOneStream = header[OPUS_FAMILY_AT] === 0;
  return {
    ...UNKNOWN,
    secondsOf: secondsOfOpus,
    silence: isOneStream ? OPUS_SILENCE : null,
  };
}

/** Where the first header of Vorbis has the lengths of its blocks. */
const VORBIS_BLOCKS_AT = 28;

/**
 * The packets of Vorbis with the three headers as FFmpeg has them: a 2, the lengths of
 * the first two, and then all three.
 */
function vorbisPieces(header: Uint8Array, sampleRate: number): SoundPieces {
  if (header[0] !== 2) return UNKNOWN;
  let start = 1;
  // A length goes on up to the first byte that is not 255.
  for (let length = 0; length < 2; length += 1) {
    while (header[start] === 255) start += 1;
    start += 1;
  }
  const block = 2 ** ((header[start + VORBIS_BLOCKS_AT] ?? 0) & 15);
  // Zeros are a short block in which every channel is unused; half of it overlaps.
  const silence = { data: new Uint8Array(1), seconds: block / 2 / sampleRate };
  return { ...UNKNOWN, silence };
}

/** The packets of MP3 with this header of a frame. */
function mp3Pieces(header: Uint8Array): SoundPieces {
  const { seconds } = headerOf(header, 0)!;
  const reservoir = new Mp3Reservoir();
  return {
    next: (data) => reservoir.next(data),
    cut: () => reservoir.cut(),
    secondsOf: (data) => framesIn(data).frames.length * seconds,
    // As `next` gives a frame, without any main data.
    silence: { data: silentStart(silentFrame(header)), seconds },
  };
}

/** Packets that nothing is known of. */
const UNKNOWN: SoundPieces = {
  next: (data) => data,
  cut: () => {},
  secondsOf: () => null,
  silence: null,
};

/** What is known of the packets of a sound in `codec`, FFmpeg's name. */
export function soundPiecesOf(
  codec: string,
  header: Uint8Array | null,
  sampleRate: number,
): SoundPieces {
  if (!header) return UNKNOWN;
  if (codec === "aac") return aacPieces(header);
  if (codec === "opus") return opusPieces(header);
  if (codec === "vorbis") return vorbisPieces(header, sampleRate);
  if (codec === "mp3") return mp3Pieces(header);
  return UNKNOWN;
}
