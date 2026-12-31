// Small MKV files written element by element, with only the parts of the header
// that Quinoa reads (RFC 8794 for the elements, RFC 9559 for their ids).
import { bigEndian, bytesOf } from "./bytes.ts";
import { srtBytes as utf8 } from "./srt-file.ts";

/** The ids of the elements that the tests write. */
export const MKV = {
  ebml: 0x1a45dfa3,
  void: 0xec,
  crc32: 0xbf,
  segment: 0x18538067,
  seekHead: 0x114d9b74,
  seek: 0x4dbb,
  seekId: 0x53ab,
  seekPosition: 0x53ac,
  info: 0x1549a966,
  cluster: 0x1f43b675,
  tracks: 0x1654ae6b,
  entry: 0xae,
  type: 0x83,
  isDefault: 0x88,
  language: 0x22b59c,
  languageBcp47: 0x22b59d,
  name: 0x536e,
  codec: 0x86,
  codecPrivate: 0x63a2,
  audio: 0xe1,
  channels: 0x9f,
} as const;

/** A size as an element has it: in one byte when it fits, else in eight. */
export const sizeBytes = (size: number): number[] =>
  size < 0x7f ? [0x80 + size] : [0x01, ...bigEndian(size, 7)];

/** The size of an element whose end is not told. */
export const UNKNOWN_SIZE = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];

/** An element with this content. */
export function element(
  id: number,
  ...content: readonly (Uint8Array | readonly number[])[]
): Uint8Array {
  const data = bytesOf(...content);
  return bytesOf(bigEndian(id), sizeBytes(data.length), data);
}

/** An element that holds a number. */
export const uint = (id: number, value: number) =>
  element(id, bigEndian(value));

/** An element that holds a text. */
export const text = (id: number, value: string) => element(id, utf8(value));

/** The entry of an Audio track in AC-3, whose Channels element says 6. */
export const audioEntry = (...more: readonly Uint8Array[]) =>
  element(
    MKV.entry,
    uint(MKV.type, 2),
    text(MKV.codec, "A_AC3"),
    element(MKV.audio, uint(MKV.channels, 6)),
    ...more,
  );

/** What every file starts with. */
export const EBML_HEADER = element(MKV.ebml, text(0x4282, "matroska"));

/** A file whose Segment has these elements. */
export const mkvBytes = (...elements: readonly Uint8Array[]) =>
  bytesOf(EBML_HEADER, element(MKV.segment, ...elements));

/** A file whose Tracks element has these entries. */
export const mkvWithTracks = (...entries: readonly Uint8Array[]) =>
  mkvBytes(element(MKV.tracks, ...entries));
