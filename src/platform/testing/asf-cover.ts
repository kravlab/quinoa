// An ASF clip with a cover in its header, in front of the film. FFmpeg makes the streams
// of such a file in the order of the header objects, so the cover becomes the first
// picture of the file. No fixture has one.
import { LocalFile } from "../local-file.ts";
import { oldVideoFixture } from "./video-files.ts";

/** The size of the cover: another one than that of the film, which is 160×90. */
const COVER_SIDE = 64;

/** The Extended Content Description Object of ASF, as its bytes are in a file. */
const CONTENT_DESCRIPTION = [
  0x40, 0xa4, 0xd0, 0xd2, 0x07, 0xe3, 0xd2, 0x11, 0x97, 0xf0, 0x00, 0xa0, 0xc9,
  0x5e, 0xa8, 0x50,
];

/** The value type of ASF for plain bytes. */
const BYTE_ARRAY = 1;

/**
 * Where the header has its length and the number of its objects, where its first object
 * begins, and where that one, the File Properties, has the length of the file.
 */
const HEADER_SIZE = 16;
const OBJECT_COUNT = 24;
const FIRST_OBJECT = 30;
const FILE_SIZE = 70;

/** How far into the Stream Properties Object of a picture its codec is named. */
const CODEC_IN_STREAM = 105;

/** `text` with its closing zero in UTF-16, as ASF has strings. */
const wide = (text: string): number[] =>
  [...`${text}\0`].flatMap((letter) => [letter.charCodeAt(0), 0]);

/** `value` as a number of `length` bytes, the lowest one first. */
const number = (value: number, length: number): number[] =>
  Array.from({ length }, (_, at) => Math.floor(value / 256 ** at) % 256);

/** A JPEG of one colour. */
async function coverPicture(): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(COVER_SIDE, COVER_SIDE);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "fuchsia";
  context.fillRect(0, 0, COVER_SIDE, COVER_SIDE);
  const blob = await canvas.convertToBlob({ type: "image/jpeg" });
  return new Uint8Array(await blob.arrayBuffer());
}

/** An Extended Content Description Object whose one descriptor is `picture`. */
function descriptionWith(picture: Uint8Array): Uint8Array<ArrayBuffer> {
  const name = wide("WM/Picture");
  // 3 says that it is the front of the cover; no words describe it.
  const value = [
    ...[3, ...number(picture.length, 4)],
    ...[...wide("image/jpeg"), ...wide("")],
    ...picture,
  ];
  const descriptors = [
    ...number(1, 2),
    ...[...number(name.length, 2), ...name],
    ...[...number(BYTE_ARRAY, 2), ...number(value.length, 2), ...value],
  ];
  // The length of an object counts its name and itself.
  const size = CONTENT_DESCRIPTION.length + 8 + descriptors.length;
  return new Uint8Array([
    ...CONTENT_DESCRIPTION,
    ...number(size, 8),
    ...descriptors,
  ]);
}

/** wmv2-wmav2.asf with a cover as the first object of its header. */
export const clipWithCover = (): Promise<LocalFile> => withCover(() => {});

/** As `clipWithCover`, with a film in a codec that nobody knows. */
export const unknownFilmWithCover = (): Promise<LocalFile> =>
  withCover((clip) => {
    clip.set(new TextEncoder().encode("XYZ2"), codecOfFilm(clip));
  });

/** As `clipWithCover`, without the film, so that only the sound and the cover are left. */
export const soundWithCover = (): Promise<LocalFile> =>
  withCover((clip) => {
    // Readers pass over an object of a name that they do not know.
    const name = codecOfFilm(clip) - CODEC_IN_STREAM;
    clip.fill(0xff, name, name + CONTENT_DESCRIPTION.length);
  });

/** Where `clip` names the codec of its film: the first place of two, which counts. */
const codecOfFilm = (clip: Uint8Array): number =>
  new TextDecoder("latin1").decode(clip).indexOf("WMV2");

/** As `clipWithCover`, with the bytes of the clip changed by `edit`. */
async function withCover(edit: (clip: Uint8Array) => void): Promise<LocalFile> {
  const { file } = await oldVideoFixture("wmv2-wmav2.asf");
  const clip = new Uint8Array(await file.arrayBuffer());
  edit(clip);
  const object = descriptionWith(await coverPicture());
  const head = clip.slice(0, FIRST_OBJECT);
  const rest = clip.slice(FIRST_OBJECT);
  /** Adds `added` to the number of `bytes` bytes at `at`, which is in the file. */
  const grow = (
    part: Uint8Array,
    at: number,
    bytes: number,
    added: number,
  ): void => {
    const field = part.subarray(at, at + bytes);
    const old = field.reduceRight((sum, byte) => sum * 256 + byte, 0);
    field.set(number(old + added, bytes));
  };
  grow(head, HEADER_SIZE, 8, object.length);
  grow(head, OBJECT_COUNT, 4, 1);
  grow(rest, FILE_SIZE - FIRST_OBJECT, 8, object.length);
  return new LocalFile(
    new File([head, object, rest], file.name, { type: file.type }),
  );
}
