// The old clips with pixels that are not square, which their recipes do not make: the
// bytes that tell the shape are changed, and nothing in the files moves.
import type { LocalFile } from "../local-file.ts";
import { editedOldVideo } from "./video-files.ts";

/** Every place in `bytes` where `part` begins. */
const placesOf = (bytes: Uint8Array, part: readonly number[]): number[] =>
  Array.from(bytes.keys()).filter((at) =>
    part.every((byte, index) => bytes[at + index] === byte),
  );

/** As `editedOldVideo`, with `edit` called for every place of `part`; fails without any. */
const editedAt = (
  name: string,
  part: readonly number[],
  edit: (bytes: Uint8Array, at: number) => void,
): Promise<LocalFile> =>
  editedOldVideo(name, (bytes) => {
    const places = placesOf(bytes, part);
    if (places.length === 0) throw new Error(`${name} has no such part.`);
    for (const at of places) edit(bytes, at);
  });

/** An MPEG-2 clip whose picture is to be shown as 4:3, as its codec tells. */
export const mpeg2AsFourToThree = (name: string): Promise<LocalFile> =>
  editedAt(name, [0, 0, 1, 0xb3], (bytes, at) => {
    // The number of the shape, before that of the rate (ISO/IEC 13818-2, 6.3.3).
    bytes[at + 7] = (bytes[at + 7]! & 15) | 0x20;
  });

/** What tells the size of the picture, 160x90, in the clips in Matroska. */
const MATROSKA_SIZE = [
  ...[0xe0, 0x89, 0xb0, 0x81, 160, 0xba, 0x81, 90],
  ...[0x9a, 0x81, 2],
];

/**
 * A clip in Matroska that the container wants to be shown in this size, of which no side
 * is longer than 255.
 */
export const matroskaShownAs = (
  name: string,
  width: number,
  height: number,
): Promise<LocalFile> =>
  editedAt(name, MATROSKA_SIZE, (bytes, at) => {
    // The description of the picture takes in what follows: 15 bytes of no meaning.
    bytes[at + 1] = 0x80 | (9 + 15);
    bytes.set(
      [
        ...[0x54, 0xb0, 0x81, width, 0x54, 0xba, 0x81, height],
        // An element that is passed over fills the rest.
        ...[0xec, 0x85, 0, 0, 0, 0, 0],
      ],
      at + MATROSKA_SIZE.length,
    );
  });

/** The start of the sequence header of the H.264 clips, up to the shape of a pixel. */
const H264_SEQUENCE = [0x67, 0x64, 0, 0x0b, 0xac, 0xd9, 0x42, 0x8d, 0xf9, 0x30];

/** An H.264 clip whose pixels are 3:2, as its codec tells by the number of that shape. */
export const h264WithWidePixels = (name: string): Promise<LocalFile> =>
  editedAt(name, H264_SEQUENCE, (bytes, at) => {
    // The number is in four bits each of two bytes; 15 is 3:2 (ITU-T H.264, table E-1).
    bytes[at + 10] = (bytes[at + 10]! & 15) | 0xf0;
  });

/** As `h264WithWidePixels`, but the codec tells the two sides themselves. */
export const h264WithMeasuredPixels = (name: string): Promise<LocalFile> =>
  editedAt(name, H264_SEQUENCE, (bytes, at) => {
    // The number 255, 3 and 2 in 16 bits each, no for all that could follow, and the end.
    // Zeros may come behind that.
    bytes.fill(0, at + 9, at + 25);
    bytes.set([0x3f, 0xf0, 0x00, 0x30, 0x00, 0x20, 0x08], at + 9);
  });
