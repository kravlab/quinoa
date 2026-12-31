// The boxes in a sample description that hold the settings of its codec: how many
// channels they tell. The description itself often claims two, whatever is true.
import { numberIn } from "../header-reading.ts";

/** The box that a codec has, and what its content says. */
export interface CodecBox {
  readonly type: string;
  /** How many channels it tells; null or 0 when it does not. */
  channelsIn(content: Uint8Array): number | null;
}

/** How many channels each audio coding mode of AC-3 stands for, without the LFE. */
const AC3_CHANNELS = [2, 1, 2, 3, 3, 4, 4, 5];

/** The channels of a mode of AC-3, of which the low 3 bits count, and an LFE bit. */
const ac3Channels = (mode: number, lfe: number) =>
  AC3_CHANNELS[mode & 7]! + (lfe & 1);

/** The channels of the bits that are set, where `each` has those of every bit from the lowest on. */
const channelsOfBits = (bits: number, each: readonly number[]) =>
  each.reduce((sum, channels, bit) => sum + ((bits >> bit) & 1) * channels, 0);

/**
 * What the bits of `chan_loc` in `dec3` add, the channels of the dependent
 * substreams (ETSI TS 102 366): pairs, and single ones such as a second LFE.
 */
const EAC3_LOCATIONS = [2, 2, 1, 1, 2, 2, 2, 1, 1];

/** The channels that the first independent substream and its dependent ones have. */
function eac3Channels([, , , mode = 0, high = 0, low = 0]: Uint8Array): number {
  const own = ac3Channels(mode >> 1, mode);
  const dependents = (high >> 1) & 0xf;
  const locations = (high & 1) * 256 + low;
  return dependents > 0 ? own + channelsOfBits(locations, EAC3_LOCATIONS) : own;
}

/** What the bits of the channel layout in `ddts` stand for (ETSI TS 102 114). */
const DTS_SPEAKERS = [1, 2, 2, 1, 1, 2, 2, 1, 1, 2, 2, 2, 1, 2, 1, 2];

/** `ddts`, which all variants of DTS have. */
const DDTS: CodecBox = {
  type: "ddts",
  channelsIn: (content) =>
    channelsOfBits(numberIn(content.subarray(17, 19)), DTS_SPEAKERS),
};

/** The boxes by the type of the sample description. */
const CODEC_BOXES = new Map<string, CodecBox>([
  [
    "ac-3",
    {
      type: "dac3",
      channelsIn: ([, mode = 0]: Uint8Array) =>
        ac3Channels(mode >> 3, mode >> 2),
    },
  ],
  ["ec-3", { type: "dec3", channelsIn: eac3Channels }],
  ["Opus", { type: "dOps", channelsIn: ([, count = 0]: Uint8Array) => count }],
  [
    "fLaC",
    {
      type: "dfLa",
      // 3 bits in the STREAMINFO block, which has one less than there are.
      channelsIn: ({ [20]: byte }: Uint8Array) =>
        byte === undefined ? null : ((byte >> 1) & 7) + 1,
    },
  ],
  [
    "alac",
    {
      type: "alac",
      channelsIn: ({ [13]: count }: Uint8Array) => count ?? null,
    },
  ],
]);

/** The box that a sample description of this type has for its codec, if one is known. */
export const codecBoxOf = (type: string): CodecBox | undefined =>
  type.startsWith("dts") ? DDTS : CODEC_BOXES.get(type);
