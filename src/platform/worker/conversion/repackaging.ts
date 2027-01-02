// Finds out whether the browser decodes a stream as it is in the file, which is then only
// repackaged (D10).
import { repackagedAs } from "./browser-codec.ts";
import type { TrackKind } from "./conversion-messages.ts";
import { mimeTypeOf } from "./encoder-candidates.ts";
import type { IsPlayable } from "./encoder-choice.ts";
import type { FileInput } from "./file-input.ts";
import { readH264Sequence } from "./h264-sequence.ts";
import {
  check,
  type Fraction,
  type LibAv,
  type Pointer,
  type Stream,
} from "./libav.ts";
import { headerInside, type CopiedStream } from "./muxed-stream.ts";
import { h264SequenceHeader } from "./nal-units.ts";
import { pixelOfContainer, setPixel } from "./pixel-shape.ts";
import { storedPacket, type StoredPacket } from "./stored-packet.ts";

/** A stream that is only repackaged. */
export interface Repackaging {
  /** The index of the stream in the file. */
  readonly index: number;
  /** The timestamp, in seconds, at which the timeline of Quinoa is 0. */
  readonly origin: number;
  readonly stream: CopiedStream;
  /** What the codec needs up front; null when it is in the packets. */
  readonly header: Uint8Array<ArrayBuffer> | null;
  readonly mimeType: string;
  /** The first packet of the file; null when none was found soon. */
  readonly first: StoredPacket | null;
}

/**
 * The shape of a pixel that the header of `codec` tells of; null when it tells none. A
 * browser does not look there.
 */
function pixelOfCodec(
  codec: string,
  header: Uint8Array | null,
): Fraction | null {
  if (codec !== "h264" || !header) return null;
  const sequence = h264SequenceHeader(header);
  return sequence && readH264Sequence(sequence).pixel;
}

/** A copy of the AVCodecParameters of `stream`, of this codec, with another header. */
async function parametersWith(
  libav: LibAv,
  stream: Stream,
  codec: string,
  header: Uint8Array | null,
): Promise<Pointer> {
  const parameters = await libav.avcodec_parameters_alloc();
  const copied = await libav.avcodec_parameters_copy(
    parameters,
    stream.codecpar,
  );
  await check(libav, copied, "The description of a stream was not copied");
  if (header) {
    const at = await headerInside(libav, header);
    // The one before stays in memory, a few bytes once for each file.
    await libav.AVCodecParameters_extradata_s(parameters, at);
    await libav.AVCodecParameters_extradata_size_s(parameters, header.length);
  }
  const pixel = pixelOfContainer(libav, stream) ?? pixelOfCodec(codec, header);
  if (pixel) setPixel(libav, parameters, pixel);
  return parameters;
}

/**
 * How `stream` of `input` is repackaged; null when the browser does not decode it. What
 * is read for that, `input` gives later all the same.
 */
export async function findRepackaging(
  libav: LibAv,
  input: FileInput,
  stream: Stream,
  kind: TrackKind,
  isPlayable: IsPlayable,
): Promise<Repackaging | null> {
  const codec = await libav.avcodec_get_name(stream.codec_id);
  const told = await libav.ff_copyout_codecpar(stream.codecpar);
  const first = await input.peek(stream.index);
  const { origin } = input;
  const repackaged = repackagedAs(codec, told, first);
  if (!repackaged) return null;
  const { container, header } = repackaged;
  const mimeType = mimeTypeOf(kind, container, repackaged.codec);
  if (!(await isPlayable(mimeType))) return null;
  return {
    ...{ index: stream.index, origin, header, mimeType },
    stream: {
      ...{ codec, container },
      parameters: await parametersWith(libav, stream, codec, header),
      ...(kind === "audio" && { sampleRate: told.sample_rate }),
    },
    first: first && storedPacket(libav, first, origin),
  };
}
