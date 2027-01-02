// The sample description of an Audio track in an MP4 or QuickTime file: its codec
// and its channels.
import {
  aac,
  CODECS,
  heardChannels,
  unknownCodec,
  type AudioCodec,
} from "../codecs.ts";
import { NotUnderstood, numberIn } from "../../containers/header-reading.ts";
import type { Box, BoxReader } from "../../containers/mp4-boxes.ts";
import {
  ALAC,
  DAC3,
  DDTS,
  DEC3,
  DFLA,
  DOPS,
  type CodecBox,
} from "./codec-boxes.ts";
import { elementaryStream } from "./es-descriptor.ts";
import type { Sound } from "./sound.ts";

/** Samples without compression: the types of QuickTime, then the two of MP4. */
const PCM_TYPES = [
  ...["twos", "sowt", "raw ", "NONE", "in24", "in32", "fl32", "fl64", "lpcm"],
  ...["ipcm", "fpcm"],
];

/** What a type of a sample description stands for. */
interface SampleType {
  readonly codec: AudioCodec;
  /** The box with the settings of the codec, when its channels are read there. */
  readonly box?: CodecBox;
}

/** The known types of a sample description, but for those of DTS. */
const BY_TYPE = new Map<string, SampleType>([
  ["ac-3", { codec: CODECS.ac3, box: DAC3 }],
  ["ec-3", { codec: CODECS.eac3, box: DEC3 }],
  ["Opus", { codec: CODECS.opus, box: DOPS }],
  ["fLaC", { codec: CODECS.flac, box: DFLA }],
  ["alac", { codec: CODECS.alac, box: ALAC }],
  ["mlpa", { codec: CODECS.trueHd }],
  [".mp3", { codec: CODECS.mp3 }],
  // "ms" and the number of MP3 in WAV files, 0x55.
  ["ms\0U", { codec: CODECS.mp3 }],
  ...PCM_TYPES.map((type) => [type, { codec: CODECS.pcm }] as const),
]);

/** What all variants of DTS stand for. */
const DTS: SampleType = { codec: CODECS.dts, box: DDTS };

/** What a sample description of this type stands for. */
const sampleTypeOf = (type: string): SampleType =>
  // The types of all variants of DTS start with "dts".
  type.startsWith("dts")
    ? DTS
    : (BY_TYPE.get(type) ?? { codec: unknownCodec(type) });

/** The fields that a sample description of sound has in front of its boxes. */
interface Fields {
  /** Where they end. */
  readonly end: number;
  /** Where the number of channels is. */
  readonly channels: readonly [from: number, to: number];
}

/** The fields of version 0, the only ones of MP4. */
const PLAIN: Fields = { end: 28, channels: [16, 18] };

/** The fields of the later versions of QuickTime. */
const EXTENDED = new Map<number, Fields>([
  [1, { end: 44, channels: [16, 18] }],
  [2, { end: 64, channels: [40, 44] }],
]);

/** Where the sample descriptions start in `stsd`, behind their number. */
const ENTRIES_AT = 8;

/** Where a sample description has its version. */
const VERSION = [8, 10] as const;

/** The most bytes of the box of a codec that are read: far more than are needed. */
const MAX_CONFIG_BYTES = 512;

/** The first sample description in `stsd`; an Audio track mostly has only one. */
async function firstEntry(reader: BoxReader, stsd: Box): Promise<Box> {
  for await (const entry of reader.inside(stsd, ENTRIES_AT)) return entry;
  throw new NotUnderstood("A track has no sample description.");
}

/** The fields of `entry`, of the version that it has. */
async function fieldsOf(
  reader: BoxReader,
  stsd: Box,
  entry: Box,
): Promise<Fields> {
  // In MP4 a version 1 has no more fields, but then `stsd` has the version 1 too.
  const [listVersion] = await reader.startOf(stsd, 1);
  if (listVersion !== 0) return PLAIN;
  const start = await reader.startOf(entry, PLAIN.end);
  return EXTENDED.get(numberIn(start.subarray(...VERSION))) ?? PLAIN;
}

/** Finds the start of the content of the box of a codec; null for one that is not there. */
type FindContent = (type: string) => Promise<Uint8Array | null>;

/** How the box of its codec is found in `entry`, whose boxes start at `from`. */
async function codecBoxesIn(
  reader: BoxReader,
  entry: Box,
  from: number,
): Promise<FindContent> {
  const boxes = await reader.childrenOf(entry, from);
  const wave = boxes.get("wave");
  const wrapped = wave && (await reader.childrenOf(wave));
  return async (type) => {
    const box = boxes.get(type) ?? wrapped?.get(type);
    if (!box) return null;
    return reader.startOf(box, Math.min(box.end - box.data, MAX_CONFIG_BYTES));
  };
}

/** What the box of the codec of a sample description of this type tells. */
async function toldByCodec(type: string, find: FindContent): Promise<Sound> {
  if (type === "mp4a") {
    const content = await find("esds");
    const stream = content && elementaryStream(content);
    return stream ?? { codec: aac(), channels: null };
  }
  const { codec, box } = sampleTypeOf(type);
  const content = box ? await find(box.type) : null;
  return {
    codec,
    channels: box && content ? box.channelsIn(content) : null,
  };
}

/** The sound that the first sample description in `stsd` describes. */
export async function soundIn(reader: BoxReader, stsd: Box): Promise<Sound> {
  const entry = await firstEntry(reader, stsd);
  const { end, channels } = await fieldsOf(reader, stsd, entry);
  const fields = await reader.startOf(entry, end);
  const claimed = numberIn(fields.subarray(...channels));
  const find = await codecBoxesIn(reader, entry, end);
  const told = await toldByCodec(entry.type, find);
  return {
    codec: told.codec,
    channels: heardChannels(told.codec, told.channels || claimed) || null,
  };
}
