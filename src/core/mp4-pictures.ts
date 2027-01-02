// The pictures of an MP4, 3GP or QuickTime file (ISO/IEC 14496-12), by what its
// `trak` boxes say.
import { NotUnderstood, typeIn } from "./containers/header-reading.ts";
import { BoxReader, type Box } from "./containers/mp4-boxes.ts";
import type { PickedFile } from "./file-access.ts";
import {
  browserType,
  PICTURE_CODECS,
  type ConvertiblePicture,
  type PictureCodec,
} from "./picture-types.ts";

/** The handler type of a picture, and where its box has it. */
const PICTURE = "vide";
const HANDLER_TYPE_AT = 8;

/** Where the sample descriptions start in `stsd`, behind their number. */
const ENTRIES_AT = 8;

/** The bytes of the fields of a sample description of a picture, before its boxes. */
const ENTRY_FIELD_BYTES = 78;

/** A codec that the decoder lacks, as a sample description stands for it. */
interface SampleType {
  readonly codec: PictureCodec;
  /** The box in the description with the settings of the codec. */
  readonly box?: string;
}

const H264: SampleType = { codec: PICTURE_CODECS.h264, box: "avcC" };
const HEVC: SampleType = { codec: PICTURE_CODECS.hevc, box: "hvcC" };

/** The sample descriptions of those codecs, by their types. */
const BY_ENTRY = new Map<string, SampleType>([
  ["avc1", H264],
  ["avc3", H264],
  ["hvc1", HEVC],
  ["hev1", HEVC],
  ["vp08", { codec: PICTURE_CODECS.vp8 }],
  ["vp09", { codec: PICTURE_CODECS.vp9 }],
  ["av01", { codec: PICTURE_CODECS.av1 }],
  ["vc-1", { codec: PICTURE_CODECS.vc1 }],
]);

/** The type that the sample description of this picture track asks for. */
async function typeOf(
  reader: BoxReader,
  media: Box,
): Promise<ConvertiblePicture> {
  const information = (await reader.childrenOf(media)).get("minf");
  const table =
    information && (await reader.childrenOf(information)).get("stbl");
  const descriptions = table && (await reader.childrenOf(table)).get("stsd");
  if (!descriptions) return null;
  for await (const entry of reader.inside(descriptions, ENTRIES_AT)) {
    const known = BY_ENTRY.get(entry.type);
    if (!known) return null;
    const boxes = await reader.childrenOf(entry, ENTRY_FIELD_BYTES);
    const config = known.box ? boxes.get(known.box) : undefined;
    return browserType(
      known.codec,
      config ? await reader.contentOf(config) : null,
    );
  }
  return null;
}

/** As `typeOf`; a damaged description still leaves a picture, of a codec not named. */
async function namedTypeOf(
  reader: BoxReader,
  media: Box,
): Promise<ConvertiblePicture> {
  try {
    return await typeOf(reader, media);
  } catch (error) {
    if (!(error instanceof NotUnderstood)) throw error;
    return null;
  }
}

/** The media box of this `trak` box when it is one of a picture. */
async function pictureMedia(reader: BoxReader, trak: Box): Promise<Box | null> {
  const media = (await reader.childrenOf(trak)).get("mdia");
  const handler = media && (await reader.childrenOf(media)).get("hdlr");
  if (!media || !handler) return null;
  const start = await reader.startOf(handler, HANDLER_TYPE_AT + 4);
  return typeIn(start.subarray(HANDLER_TYPE_AT)) === PICTURE ? media : null;
}

/**
 * The pictures that the header names, wherever it is. Behind a damaged part none is
 * looked for: the decoder cannot do without the header either.
 */
export async function mp4Pictures(
  file: PickedFile,
): Promise<readonly ConvertiblePicture[]> {
  const reader = new BoxReader(file);
  const pictures: ConvertiblePicture[] = [];
  try {
    for await (const movie of reader.topLevel()) {
      if (movie.type !== "moov") continue;
      for await (const box of reader.inside(movie)) {
        if (box.type !== "trak") continue;
        const media = await pictureMedia(reader, box);
        if (media) pictures.push(await namedTypeOf(reader, media));
      }
    }
  } catch (error) {
    if (!(error instanceof NotUnderstood)) throw error;
  }
  return pictures;
}
