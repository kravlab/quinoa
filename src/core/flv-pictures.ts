// The picture of an FLV file, by the first tag that holds a piece of it.
import { typeIn } from "./containers/header-reading.ts";
import {
  browserType,
  PICTURE_CODECS,
  pictureOfFourCc,
  type ConvertiblePicture,
  type PictureCodec,
} from "./picture-types.ts";

/** Where the first tag is, and what a tag has besides its data. */
const TAGS_AT = 13;
const TAG_HEADER_BYTES = 11;
const TAG_END_BYTES = 4;

/** The type of a tag that holds a picture. */
const PICTURE_TAG = 9;

/** The codecs that the decoder lacks, by their ids in the first byte of a tag. */
const BY_ID = new Map<number, PictureCodec>([
  [3, PICTURE_CODECS.screenVideo],
  [4, PICTURE_CODECS.vp6],
  [5, PICTURE_CODECS.vp6],
  [6, PICTURE_CODECS.screenVideo],
  [7, PICTURE_CODECS.h264],
]);

/** The bit of that byte that says that a FourCC follows instead of an id. */
const FOUR_CC_FOLLOWS = 0x80;

/** The packet type of a tag that holds the settings of the codec. */
const SETTINGS = 0;

/** The picture that the data of a picture tag names. */
function pictureOf(data: Uint8Array): ConvertiblePicture {
  const [first = 0, second] = data;
  // The settings, an avcC or hvcC, are behind the codec and what tells the time.
  const settings = data.subarray(5);
  if (first & FOUR_CC_FOLLOWS) {
    const isSettings = (first & 0x0f) === SETTINGS;
    return pictureOfFourCc(
      typeIn(data.subarray(1, 5)),
      isSettings ? settings : null,
    );
  }
  const codec = BY_ID.get(first & 0x0f);
  if (!codec) return null;
  return browserType(codec, second === SETTINGS ? settings : null);
}

/**
 * The picture of an FLV file that starts with `bytes`; none without a picture tag
 * there. The flags in front of the tags should tell it as well, but are known to be
 * wrong.
 */
export function flvPictures(bytes: Uint8Array): ConvertiblePicture[] {
  let at = TAGS_AT;
  while (at + TAG_HEADER_BYTES <= bytes.length) {
    const [type = 0, high = 0, middle = 0, low = 0] = bytes.subarray(at);
    const size = high * 0x10000 + middle * 0x100 + low;
    const data = at + TAG_HEADER_BYTES;
    if (type === PICTURE_TAG) {
      return [pictureOf(bytes.subarray(data, data + size))];
    }
    at = data + size + TAG_END_BYTES;
  }
  return [];
}
