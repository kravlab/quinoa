// Small MP4 and QuickTime files written box by box, with only the parts of the
// header that Quinoa reads (ISO/IEC 14496-12, QuickTime File Format).
import { bigEndian, bytesOf } from "./bytes.ts";

/** What is put into a box. */
type Content = Uint8Array | readonly number[];

/** The bytes of a text whose characters are all below U+0100, one for each. */
export const latin = (text: string): number[] =>
  Array.from(text, (character) => character.charCodeAt(0));

/** `count` zero bytes, for fields that Quinoa does not read. */
export const zeros = (count: number) => new Uint8Array(count);

/** A box with this content. */
export function box(type: string, ...content: readonly Content[]): Uint8Array {
  const data = bytesOf(...content);
  return bytesOf(bigEndian(data.length + 8, 4), latin(type), data);
}

/** The start of a box that has its size in 64 bits, for `length` bytes of content. */
export const longBoxStart = (type: string, length: number): Uint8Array =>
  bytesOf([0, 0, 0, 1], latin(type), bigEndian(length + 16, 8));

/** A language as an `mdhd` box has it: three letters of 5 bits each. */
export const packed = (language: string): number =>
  latin(language).reduce((code, letter) => code * 32 + letter - 0x60, 0);

/** An `mdhd` box of version 0 that tells the language with this number. */
export const mdhd = (language: number) =>
  box("mdhd", zeros(20), bigEndian(language, 2), zeros(2));

/**
 * The fields that the sample description of a sound starts with. It claims to have
 * so many channels; `version` is that of the description in QuickTime.
 */
export const soundFields = (channels: number, version = 0): Uint8Array =>
  bytesOf(
    [0, 0, 0, 0, 0, 0, 0, 1],
    bigEndian(version, 2),
    zeros(6),
    bigEndian(channels, 2),
    [0, 16, 0, 0, 0, 0],
    [0xbb, 0x80, 0, 0],
  );

/** The sample description of a sound with these boxes. */
export const soundEntry = (
  type: string,
  channels: number,
  ...boxes: readonly Uint8Array[]
) => box(type, soundFields(channels), ...boxes);

/** The parts of a `trak` box that a test is about; the others are ordinary. */
export interface TrakParts {
  /** What the track holds, as "soun" or "vide". */
  readonly handler?: string;
  /** The low byte of the flags in `tkhd`, whose lowest bit is "enabled". */
  readonly flags?: number;
  /** What `mdia` has in front of its handler, `mdhd` in English unless told. */
  readonly media?: readonly Uint8Array[];
  /** The content of `stsd` behind its version. */
  readonly entries?: readonly Uint8Array[];
  /** The version of `stsd`. */
  readonly entriesVersion?: number;
  /** What `trak` has at its end. */
  readonly more?: readonly Uint8Array[];
}

/** A box that holds a track, by default an enabled Audio track in AC-3 with 6 channels. */
export function trak({
  handler = "soun",
  flags = 7,
  media = [mdhd(packed("eng"))],
  entries = [soundEntry("ac-3", 2, box("dac3", [0x10, 0x3d, 0xe0]))],
  entriesVersion = 0,
  more = [],
}: TrakParts = {}): Uint8Array {
  const description = box(
    "stsd",
    [entriesVersion],
    zeros(3),
    bigEndian(entries.length, 4),
    ...entries,
  );
  return box(
    "trak",
    box("tkhd", [0, 0, 0, flags], zeros(80)),
    box(
      "mdia",
      ...media,
      box("hdlr", zeros(8), latin(handler), zeros(12), latin("SoundHandler\0")),
      box("minf", box("smhd", zeros(8)), box("stbl", description)),
    ),
    ...more,
  );
}

/** What an MP4 file starts with. */
export const FTYP = box("ftyp", latin("isom"), zeros(4), latin("isommp42"));

/** A file whose `moov` box has these boxes. */
export const mp4WithTracks = (...boxes: readonly Uint8Array[]) =>
  bytesOf(FTYP, box("moov", box("mvhd", zeros(100)), ...boxes));

/** The size of a descriptor, 7 bits in each of `length` bytes. */
const descriptorSize = (size: number, length: number) =>
  Array.from({ length }, (_, index) => {
    const rest = length - 1 - index;
    return ((size >> (7 * rest)) & 0x7f) | (rest > 0 ? 0x80 : 0);
  });

/** A descriptor of an `esds` box, whose size takes `sizeLength` bytes. */
const descriptor = (
  sizeLength: number,
  tag: number,
  ...content: readonly Content[]
) => {
  const data = bytesOf(...content);
  return bytesOf([tag], descriptorSize(data.length, sizeLength), data);
};

/**
 * An `esds` box for this object type, with an AudioSpecificConfig unless null.
 * `start` is the id and the flags of the stream, and what the flags announce;
 * every size takes `sizeLength` bytes.
 */
export const esds = (
  objectType: number,
  config: readonly number[] | null,
  start: readonly number[] = [0, 1, 0],
  sizeLength = 1,
) =>
  box(
    "esds",
    zeros(4),
    descriptor(
      sizeLength,
      3,
      start,
      descriptor(
        sizeLength,
        4,
        [objectType, 0x15],
        zeros(11),
        config ? descriptor(sizeLength, 5, config) : [],
      ),
      descriptor(sizeLength, 6, [2]),
    ),
  );
