// The codecs of pictures that the decoder of old formats lacks, and what a browser is
// asked whether it decodes them (ADR 0005, D10): Conversion only repackages those.
import { numberIn } from "./containers/header-reading.ts";

/**
 * A picture that Conversion might show: the type that the browser has to decode for
 * that; null when the decoder may show it, which it also may with a codec that the
 * header does not name or that is not known here.
 */
export type ConvertiblePicture = string | null;

/** A codec that the decoder lacks. */
export interface PictureCodec {
  /** The type of a common profile, for a header that does not tell its own. */
  readonly common: string;
  /** How the settings of the codec tell the type of the profile that is used. */
  readonly profile?: {
    /** The bytes that the type is read from. */
    readonly bytes: number;
    typeIn(config: Uint8Array): string;
  };
}

/** The type of a picture in an MP4 file, by the codec string of it. */
const mp4Type = (codec: string): string => `video/mp4; codecs="${codec}"`;

/** Numbers as hexadecimal digits, two for a byte. */
const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * The codec string of H.264 by three bytes: its profile, the limits of that and its
 * level. They stand alike in an avcC and in a sequence header, behind the first byte.
 */
export const h264Codec = (limits: Uint8Array): string => `avc1.${hex(limits)}`;

/** The profile spaces of HEVC, of which the first has no letter. */
const HEVC_SPACES = ["", "A", "B", "C"];

/**
 * The codec string of HEVC (ISO/IEC 14496-15, annex E) by twelve bytes: its profile and
 * tier, limits and level. They stand alike in an hvcC and in a sequence header.
 */
export function hevcCodec(limits: Uint8Array): string {
  const [first = 0] = limits;
  const space = HEVC_SPACES[first >> 6]!;
  const tier = first & 0x20 ? "H" : "L";
  const level = numberIn(limits.subarray(11, 12));
  // The flags of compatibility are written with the last one first.
  const flags = numberIn(limits.subarray(1, 5)).toString(2).padStart(32, "0");
  const reversed = Number.parseInt([...flags].reverse().join(""), 2);
  const others = [...limits.subarray(5, 11)];
  const used = others.slice(0, others.findLastIndex((byte) => byte > 0) + 1);
  return [
    `hev1.${space}${first & 0x1f}.${reversed.toString(16)}.${tier}${level}`,
    ...used.map((byte) => byte.toString(16)),
  ].join(".");
}

/** The codecs by their names. */
export const PICTURE_CODECS = {
  h264: {
    common: mp4Type("avc1.42E01E"),
    profile: {
      bytes: 4,
      typeIn: (avcC) => mp4Type(h264Codec(avcC.subarray(1, 4))),
    },
  },
  hevc: {
    common: mp4Type("hev1.1.6.L93.B0"),
    profile: {
      bytes: 13,
      typeIn: (hvcC) => mp4Type(hevcCodec(hvcC.subarray(1, 13))),
    },
  },
  // Browsers know VP8 and VP9 in WebM, into which Conversion puts them.
  vp8: { common: 'video/webm; codecs="vp8"' },
  vp9: { common: 'video/webm; codecs="vp09.00.10.08"' },
  av1: { common: mp4Type("av01.0.04M.08") },
  vc1: { common: mp4Type("vc-1") },
  // No browser is known to have these, but it is asked all the same (D10).
  wmv3: { common: mp4Type("wmv3") },
  vp6: { common: mp4Type("vp6f") },
  screenVideo: { common: mp4Type("fsv1") },
} as const satisfies Record<string, PictureCodec>;

const { h264, hevc, vp8, vp9, av1, vc1, wmv3 } = PICTURE_CODECS;

/** Those codecs by the FourCCs of Windows, in small letters. */
const BY_FOUR_CC = new Map<string, PictureCodec>([
  ["h264", h264],
  ["x264", h264],
  ["avc1", h264],
  ["davc", h264],
  ["hevc", hevc],
  ["h265", hevc],
  ["hvc1", hevc],
  ["hev1", hevc],
  ["vp80", vp8],
  ["vp08", vp8],
  ["vp90", vp9],
  ["vp09", vp9],
  ["av01", av1],
  ["wvc1", vc1],
  ["wmva", vc1],
  ["wmv3", wmv3],
]);

/** The version that an avcC and an hvcC start with. */
const CONFIG_VERSION = 1;

/**
 * The type that a browser is asked for `codec`: of the profile that `config`, its
 * settings in the file, tells, and else of a common one.
 */
export function browserType(
  { common, profile }: PictureCodec,
  config: Uint8Array | null,
): string {
  const tells =
    profile && config?.[0] === CONFIG_VERSION && config.length >= profile.bytes;
  return tells ? profile.typeIn(config) : common;
}

/**
 * The picture that a FourCC names, whatever the case of its letters; `config` is as
 * for `browserType`.
 */
export function pictureOfFourCc(
  fourCc: string,
  config: Uint8Array | null = null,
): ConvertiblePicture {
  const codec = BY_FOUR_CC.get(fourCc.toLowerCase());
  return codec ? browserType(codec, config) : null;
}
