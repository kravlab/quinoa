// Tells the cover of a file from its film: FFmpeg makes a picture stream of both, and the
// built libav.js does not give the mark that it puts on a cover.
import type { FileInput } from "./file-input.ts";
import { timestampOf, type LibAv, type Stream } from "./libav.ts";

/** The unit of the timestamps of a stream that no demuxer has set one for. */
const UNSET_UNIT = 90_000;

/**
 * Whether `stream` is a cover. It is a JPEG, as the build decodes no other still image,
 * and comes from the header of the file, so it has neither timestamps nor a unit for
 * them. Each container that holds films in Motion JPEG gives those both. Without a packet
 * nothing is known, and the stream counts as a film.
 */
export async function isCover(
  libav: LibAv,
  input: FileInput,
  stream: Stream,
): Promise<boolean> {
  if ((await libav.avcodec_get_name(stream.codec_id)) !== "mjpeg") return false;
  if (stream.time_base_num !== 1 || stream.time_base_den !== UNSET_UNIT) {
    return false;
  }
  const first = await input.peek(stream.index);
  return (
    first !== null &&
    timestampOf(libav, first.pts, first.ptshi) === null &&
    timestampOf(libav, first.dts, first.dtshi) === null
  );
}
