// The Audio tracks of a file as FFmpeg tells of them (D26).
import type { AudioTrackDescription } from "../../../core/audio/audio-track.ts";
import { aac, CODECS, unknownCodec } from "../../../core/audio/codecs.ts";
import { canonicalLanguage } from "../../../core/audio/language.ts";
import { trackName } from "../../../core/audio/track-name.ts";
import type { LibAv, Stream } from "./libav.ts";

/** The usual short names by the beginning of FFmpeg's ones, the longer ones first. */
const NAMES: readonly (readonly [start: string, name: string])[] = [
  ["aac", aac().name],
  ["ac3", CODECS.ac3.name],
  ["adpcm", "ADPCM"],
  ["alac", CODECS.alac.name],
  ["dts", CODECS.dts.name],
  ["eac3", CODECS.eac3.name],
  ["flac", CODECS.flac.name],
  ["mlp", "MLP"],
  ["mp2", CODECS.mp2.name],
  ["mp3", CODECS.mp3.name],
  ["opus", CODECS.opus.name],
  ["pcm", CODECS.pcm.name],
  ["truehd", CODECS.trueHd.name],
  ["vorbis", CODECS.vorbis.name],
  ["wma", "WMA"],
];

/** The name that users know a codec by, which FFmpeg calls `id`. */
const codecName = (id: string): string =>
  NAMES.find(([start]) => id.startsWith(start))?.[1] ?? unknownCodec(id).name;

/**
 * Describes `streams`, the Audio tracks in the order of the file. Which one is the
 * default is not told: libav.js has no access to it, and of the containers that the
 * page does not read itself hardly one knows it.
 */
export async function describeAudioTracks(
  libav: LibAv,
  streams: readonly Stream[],
): Promise<AudioTrackDescription[]> {
  const tracks: AudioTrackDescription[] = [];
  for (const [index, stream] of streams.entries()) {
    const channels = await libav.AVCodecParameters_ch_layout_nb_channels(
      stream.codecpar,
    );
    tracks.push({
      number: index + 1,
      language: canonicalLanguage(stream.metadata?.["language"] ?? null),
      name: trackName(stream.metadata?.["title"] ?? null),
      codec: codecName(await libav.avcodec_get_name(stream.codec_id)),
      channels: channels > 0 ? channels : null,
      isDefault: false,
    });
  }
  return tracks;
}
