// Which pictures of a file Conversion might show (ADR 0005), told from its content,
// never from its name or its type (D24). It knows the formats that the build of the
// decoder reads (public/decoder-source/fragments.json).
import { startsWithBox } from "./containers/mp4-boxes.ts";
import type { PickedFile } from "./file-access.ts";
import { flvPictures } from "./flv-pictures.ts";
import { matroskaPictures } from "./matroska-pictures.ts";
import { mp4Pictures } from "./mp4-pictures.ts";
import { pictureOfFourCc, type ConvertiblePicture } from "./picture-types.ts";

/**
 * How much of the start of a file is looked at, 1 MiB: room for the header of each
 * format, and in a stream without one for a good many pictures.
 */
const START_BYTES = 1024 * 1024;

/** How many bytes become text at once: more are too many arguments for a call. */
const CHUNK_BYTES = 8192;

/** The start of a file in both forms that it is looked at. */
interface Start {
  readonly bytes: Uint8Array;
  /** A character for each byte, so that a pattern can look for bytes. */
  readonly text: string;
}

/** The start of `file`. */
async function startOf(file: PickedFile): Promise<Start> {
  const bytes = await file.read(0, START_BYTES);
  let text = "";
  for (let at = 0; at < bytes.length; at += CHUNK_BYTES) {
    text += String.fromCharCode(...bytes.subarray(at, at + CHUNK_BYTES));
  }
  return { bytes, text };
}

/** What comes in front of the type of each part of an MPEG stream. */
const START_CODE = "\0\0\x01";

/** The type of a pack of an MPEG program stream. */
const MPEG_PACK = "\xba";

/** The types of a packet with a piece of a picture, of whatever codec. */
const MPEG_PICTURES = { first: "\xe0", last: "\xef" };

/** Whether one of the packets in an MPEG stream holds a piece of a picture. */
const hasMpegPicture = ({ text }: Start): boolean =>
  text
    .split(START_CODE)
    .slice(1)
    .some(
      ([type = ""]) =>
        type >= MPEG_PICTURES.first && type <= MPEG_PICTURES.last,
    );

/**
 * What a picture without a container starts with behind its start code: one of
 * MPEG-1 and 2, MPEG-4, H.264 (the last ones of a single byte) or HEVC.
 */
const BARE_PICTURES = [
  ...["\xb3", "\xb0", "\x09", "\x27", "\x47", "\x67"],
  ...["\x40\x01", "\x42\x01", "\x46\x01"],
];

/** Whether it is a picture without a container. */
function isBarePicture({ text }: Start): boolean {
  const at = text.indexOf(START_CODE);
  // H.264 and HEVC may have one zero more in front.
  if (at !== 0 && at !== 1) return false;
  const typeAt = at + START_CODE.length;
  return BARE_PICTURES.some((type) => text.startsWith(type, typeAt));
}

/**
 * The sizes of a packet of a transport stream: as it is, with the time in front that
 * M2TS has, and with the check bytes behind that some recordings have.
 */
const TS_PACKET_BYTES = [188, 192, 204];

/** The byte that each packet of a transport stream starts with. */
const TS_SYNC = 0x47;

/** How many packets in a row have to start with it, which no other file does. */
const TS_PACKETS = 5;

/** Whether it is a transport stream, which a recording may start within a packet of. */
function isTransportStream({ bytes }: Start): boolean {
  const inRow = Array.from({ length: TS_PACKETS }, (_, index) => index);
  return TS_PACKET_BYTES.some((size) => {
    for (let at = 0; at < size; at += 1) {
      if (inRow.every((index) => bytes[at + index * size] === TS_SYNC)) {
        return true;
      }
    }
    return false;
  });
}

/** A format that the decoder reads. */
interface Format {
  /** Whether a file with this start is of the format. */
  recognizes(start: Start): boolean;
  /** The pictures that such a file may have. */
  pictures(
    start: Start,
    file: PickedFile,
  ): readonly ConvertiblePicture[] | Promise<readonly ConvertiblePicture[]>;
}

/** One picture of a codec that is not looked for, if there is a picture at all. */
const unnamed = (hasPicture: boolean): ConvertiblePicture[] =>
  hasPicture ? [null] : [];

/** What an ASF file starts with, and the id that its header has for a picture. */
const ASF = "\x30\x26\xb2\x75\x8e\x66\xcf\x11";
const ASF_PICTURE =
  "\xc0\xef\x19\xbc\x4d\x5b\xcf\x11\xa8\xfd\x00\x80\x5f\x5c\x44\x2b";

/**
 * The pictures of an AVI file, by the streams of the kind "vids". The format of each
 * follows in "strf", with the FourCC behind its size and 16 bytes.
 */
const aviPictures = ({ text }: Start): ConvertiblePicture[] =>
  text
    .split(/strh[^]{4}vids/)
    .slice(1)
    .map((rest) =>
      pictureOfFourCc(/strf[^]{20}([^]{4})/.exec(rest)?.[1] ?? ""),
    );

/**
 * Where the FourCC is behind the id of a picture: behind the other fields of the
 * stream properties (38 bytes), of the picture (11) and of its format (16).
 */
const ASF_FOUR_CC_AT = 65;

/** The pictures of an ASF file, by the properties of its streams. */
const asfPictures = ({ text }: Start): ConvertiblePicture[] =>
  text
    .split(ASF_PICTURE)
    .slice(1)
    .map((rest) =>
      pictureOfFourCc(rest.slice(ASF_FOUR_CC_AT, ASF_FOUR_CC_AT + 4)),
    );

/**
 * The pictures of an MKV or WebM file. Where its tracks cannot be read, the codec of
 * one starts with "V_" or "A_": without any, they are described further behind and
 * may be anything.
 */
async function mkvPictures(
  { text }: Start,
  file: PickedFile,
): Promise<readonly ConvertiblePicture[]> {
  return (
    (await matroskaPictures(file)) ??
    unnamed(/\x86[\x80-\xff]V_/.test(text) || !/\x86[\x80-\xff]A_/.test(text))
  );
}

/** The first packet of Theora in an Ogg file, and of a codec of Windows there. */
const OGG_PICTURES = ["\x80theora", "\x01video\0"];

/** The formats, in the order in which they are tried. */
const FORMATS: readonly Format[] = [
  // AVI, and DivX, which is the same: the header of a stream names its kind.
  {
    recognizes: ({ text }) => /^RIFF[^]{4}AVI/.test(text),
    pictures: aviPictures,
  },
  // WMV and ASF.
  {
    recognizes: ({ text }) => text.startsWith(ASF),
    pictures: asfPictures,
  },
  {
    recognizes: ({ text }) => text.startsWith("OggS"),
    pictures: ({ text }) =>
      unnamed(OGG_PICTURES.some((one) => text.includes(one))),
  },
  // MKV and WebM.
  {
    recognizes: ({ text }) => text.startsWith("\x1a\x45\xdf\xa3"),
    pictures: mkvPictures,
  },
  {
    recognizes: ({ text }) => text.startsWith("FLV\x01"),
    pictures: ({ bytes }) => flvPictures(bytes),
  },
  {
    recognizes: ({ bytes }) => startsWithBox(bytes),
    pictures: (_, file) => mp4Pictures(file),
  },
  // TS, M2TS and the like.
  {
    recognizes: isTransportStream,
    pictures: (start) => unnamed(hasMpegPicture(start)),
  },
  // MPG and VOB, which may start in the middle of a pack.
  {
    recognizes: ({ text }) => text.includes(START_CODE + MPEG_PACK),
    pictures: (start) => unnamed(hasMpegPicture(start)),
  },
  { recognizes: isBarePicture, pictures: () => [null] },
];

/**
 * The pictures of `file` that Conversion might show: none when the file is of no
 * format that the decoder reads, or is known to have only sound. Rejects only as
 * `file.read` does.
 */
export async function convertiblePictures(
  file: PickedFile,
): Promise<readonly ConvertiblePicture[]> {
  const start = await startOf(file);
  const format = FORMATS.find((one) => one.recognizes(start));
  return format ? format.pictures(start, file) : [];
}
