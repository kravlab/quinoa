// The pictures of an MKV or WebM file (Matroska, RFC 9559), by the CodecID of the
// entries of its tracks.
import { NotUnderstood, readAll } from "./audio/header-reading.ts";
import { childrenOf, dataOf, elementsIn } from "./audio/matroska/ebml.ts";
import { findTracks } from "./audio/matroska/matroska.ts";
import { typeIn } from "./audio/mp4/boxes.ts";
import { zeroFilledText } from "./audio/utf8.ts";
import type { PickedFile } from "./file-access.ts";
import {
  browserType,
  PICTURE_CODECS,
  pictureOfFourCc,
  type ConvertiblePicture,
  type PictureCodec,
} from "./picture-types.ts";

/** The ids of the elements that are read here. */
const ID = { entry: 0xae, codec: 0x86, codecPrivate: 0x63a2 } as const;

/** The codecs that the decoder lacks, by their CodecIDs. */
const BY_ID = new Map<string, PictureCodec>([
  ["V_MPEG4/ISO/AVC", PICTURE_CODECS.h264],
  ["V_MPEGH/ISO/HEVC", PICTURE_CODECS.hevc],
  ["V_VP8", PICTURE_CODECS.vp8],
  ["V_VP9", PICTURE_CODECS.vp9],
  ["V_AV1", PICTURE_CODECS.av1],
]);

/** What the CodecID of a picture starts with, as that of a sound does with "A_". */
const PICTURE_ID = "V_";

/**
 * The CodecID of a codec of Windows, whose CodecPrivate is a BITMAPINFOHEADER with
 * the FourCC behind 16 bytes.
 */
const WINDOWS_ID = "V_MS/VFW/FOURCC";
const FOUR_CC_AT = 16;

/**
 * The picture that an entry of this codec names; `privateData` is what CodecPrivate
 * holds, the avcC or hvcC of H.264 and HEVC, or null without one.
 */
function pictureOf(
  codecId: string,
  privateData: Uint8Array | null,
): ConvertiblePicture {
  if (codecId === WINDOWS_ID) {
    const fourCc = privateData?.subarray(FOUR_CC_AT, FOUR_CC_AT + 4);
    return fourCc ? pictureOfFourCc(typeIn(fourCc)) : null;
  }
  const codec = BY_ID.get(codecId);
  return codec ? browserType(codec, privateData) : null;
}

/** The pictures that the data of a Tracks element names, in its order. */
function picturesIn(bytes: Uint8Array): ConvertiblePicture[] {
  const pictures: ConvertiblePicture[] = [];
  for (const entry of elementsIn(bytes)) {
    if (entry.id !== ID.entry) continue;
    const children = childrenOf(bytes, entry);
    const codec = children.get(ID.codec);
    const codecId = codec && zeroFilledText(dataOf(bytes, codec));
    if (!codecId?.startsWith(PICTURE_ID)) continue;
    const settings = children.get(ID.codecPrivate);
    pictures.push(
      pictureOf(codecId, settings ? dataOf(bytes, settings) : null),
    );
  }
  return pictures;
}

/**
 * The pictures that the Tracks element names; null when it cannot be read, as of a
 * damaged file. Rejects only as `file.read` does.
 */
export async function matroskaPictures(
  file: PickedFile,
): Promise<readonly ConvertiblePicture[] | null> {
  try {
    const { data, end } = await findTracks(file);
    return picturesIn(await readAll(file, data, end - data));
  } catch (error) {
    if (!(error instanceof NotUnderstood)) throw error;
    return null;
  }
}
