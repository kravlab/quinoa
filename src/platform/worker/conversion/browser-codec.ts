// What a browser calls the codec of a stream of a file, and how its fragments are stored
// for Media Source Extensions: what the browser decodes is only repackaged (D10).
import { h264Codec, hevcCodec } from "../../../core/picture-types.ts";
import { BitReader, BitWriter } from "./bit-reader.ts";
import type { CodecParameters, PacketData } from "./libav.ts";
import { framesIn, MP3_HEADER } from "./mp3-frames.ts";
import {
  h264SequenceHeader,
  hevcSequenceHeader,
  isAvcC,
  unescaped,
} from "./nal-units.ts";
import { withoutPreSkip } from "./stream-header.ts";

/** How a stream is repackaged, if the browser decodes it. */
export interface Repackaged {
  /**
   * FFmpeg's name of the container, or "mpeg" for the frames of MP3 one behind the other,
   * which Chromium does not take in MP4.
   */
  readonly container: "mp4" | "webm" | "mpeg";
  /** What the browser is asked for; null when the container tells it all. */
  readonly codec: string | null;
  /**
   * What the muxer gets in the place of the header of the file; of MP3, which needs no
   * muxer, the header of the first frame.
   */
  readonly header: Uint8Array<ArrayBuffer> | null;
}

/** A number as two decimal digits. */
const two = (value: number): string => `${value}`.padStart(2, "0");

/** H.264 by its profile, the limits of that and its level. */
function h264(header: Uint8Array): string | null {
  const sequence = h264SequenceHeader(header);
  return sequence && h264Codec(sequence.subarray(1, 4));
}

/** HEVC by its profile, tier, level and limits. */
function hevc(header: Uint8Array): string | null {
  // An hvcC begins with the same twelve bytes as the limits in a sequence header.
  const sequence = isAvcC(header)
    ? header.subarray(1)
    : hevcSequenceHeader(header);
  if (!sequence) return null;
  const at = isAvcC(header) ? 0 : 3;
  return hevcCodec(unescaped(sequence).subarray(at, at + 12));
}

/** VP9 by its profile and depth, which begin every packet. */
function vp9({ data }: PacketData): string {
  const start = new BitReader(data);
  start.bits(2);
  const profile = start.bits(1) + 2 * start.bits(1);
  // Behind them: three flags of a keyframe, its mark, and the depth of some profiles.
  start.bits(profile === 3 ? 5 : 4);
  start.bits(24);
  const depth = profile < 2 ? 8 : start.bits(1) === 1 ? 12 : 10;
  // No container tells the level; the browser goes by the other two.
  return `vp09.${two(profile)}.51.${two(depth)}`;
}

/** AV1 by the profile, level and depth of its av1C. */
function av1(header: Uint8Array): string {
  const config = new BitReader(header.subarray(1));
  const profile = config.bits(3);
  const level = config.bits(5);
  const tier = config.bits(1) === 1 ? "H" : "M";
  const isHigh = config.bits(1) === 1;
  const depth = isHigh ? (config.bits(1) === 1 ? 12 : 10) : 8;
  return `av01.${profile}.${two(level)}${tier}.${two(depth)}`;
}

/** The header of AAC from the one of an ADTS packet; null when that is none. */
function headerOfAdts({ data }: PacketData): Uint8Array<ArrayBuffer> | null {
  const start = new BitReader(data);
  if (start.bits(12) !== 0xfff) return null;
  start.bits(4);
  const type = start.bits(2) + 1;
  const rate = start.bits(4);
  start.bits(1);
  const channels = start.bits(3);
  // The channels are told in the packets then, where the browser does not look.
  if (channels === 0) return null;
  const header = new BitWriter().add(type, 5).add(rate, 4).add(channels, 4);
  return header.bytes();
}

/**
 * How a stream of `name`, FFmpeg's one of the codec, is repackaged; null when no browser
 * is known to decode it, or the file does not tell enough. `first` is its first packet.
 */
export function repackagedAs(
  name: string,
  { extradata: header }: CodecParameters,
  first: PacketData | null,
): Repackaged | null {
  /** In MP4, and under `codec` if that could be found out. */
  const inMp4 = (codec: string | null, own = header): Repackaged | null =>
    codec === null ? null : { container: "mp4", codec, header: own };
  switch (name) {
    case "h264":
      return header && inMp4(h264(header));
    case "hevc":
      return header && inMp4(hevc(header));
    case "av1":
      return header && inMp4(av1(header));
    case "aac": {
      const own = header ?? (first && headerOfAdts(first));
      return own && inMp4(`mp4a.40.${new BitReader(own).bits(5)}`, own);
    }
    case "ac3":
      return inMp4("ac-3");
    case "eac3":
      return inMp4("ec-3");
    case "flac":
      return inMp4("flac");
    case "opus":
      return header && inMp4("opus", withoutPreSkip(header));
    // Not "mp2": the type is the same, so the answer of the browser tells nothing of it.
    case "mp3": {
      const [frame] = first ? framesIn(first.data).frames : [];
      const own = frame?.slice(0, MP3_HEADER);
      return own ? { container: "mpeg", codec: null, header: own } : null;
    }
    // MP4 holds the others not at all, or not in a way that browsers know.
    case "vorbis":
    case "vp8":
      return { container: "webm", codec: name, header };
    case "vp9":
      return first && { container: "webm", codec: vp9(first), header };
    default:
      return null;
  }
}
