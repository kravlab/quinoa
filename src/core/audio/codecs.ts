// The audio codecs that Quinoa knows, whatever container they are in.

/** How a codec is called. */
export interface AudioCodec {
  /** The usual short name. */
  readonly name: string;
  /** What a browser is asked whether it can decode it; null when no type names it. */
  readonly mimeType: string | null;
  /** The fewest channels it sounds as, when that can be more than it is stored as. */
  readonly leastChannels?: number;
}

/**
 * The known codecs. The type names the container in which browsers know the codec
 * best, which need not be the one of the file: the question is only whether there
 * is a decoder.
 */
export const CODECS = {
  mp3: { name: "MP3", mimeType: "audio/mpeg" },
  // Not "mp4a.6B", which stands for MP3 as well: a browser would say yes.
  mp2: { name: "MP2", mimeType: 'audio/mpeg; codecs="mp2"' },
  ac3: { name: "AC-3", mimeType: 'audio/mp4; codecs="ac-3"' },
  eac3: { name: "E-AC-3", mimeType: 'audio/mp4; codecs="ec-3"' },
  dts: { name: "DTS", mimeType: 'audio/mp4; codecs="dtsc"' },
  trueHd: { name: "TrueHD", mimeType: 'audio/mp4; codecs="mlpa"' },
  opus: { name: "Opus", mimeType: 'audio/webm; codecs="opus"' },
  vorbis: { name: "Vorbis", mimeType: 'audio/webm; codecs="vorbis"' },
  flac: { name: "FLAC", mimeType: 'audio/mp4; codecs="flac"' },
  alac: { name: "ALAC", mimeType: 'audio/mp4; codecs="alac"' },
  pcm: { name: "PCM", mimeType: 'audio/wav; codecs="1"' },
} as const satisfies Record<string, AudioCodec>;

/** The type of AAC-LC, the usual AAC, for a file that does not tell its own. */
const AAC_LC = 2;

/** The type of HE-AAC v2, which makes two channels out of the one that is stored. */
const HE_AAC_V2 = 29;

/** AAC of an audio object type, the N of "mp4a.40.N". */
export const aac = (objectType = AAC_LC): AudioCodec => ({
  name: "AAC",
  mimeType: `audio/mp4; codecs="mp4a.40.${objectType}"`,
  leastChannels: objectType === HE_AAC_V2 ? 2 : 1,
});

/** How many channels are heard of a track that is stored in `stored` of them. */
export const heardChannels = (codec: AudioCodec, stored: number): number =>
  Math.max(stored, codec.leastChannels ?? 0);

/** A codec that Quinoa does not know, under the id that the file has for it. */
export const unknownCodec = (id: string): AudioCodec => ({
  name: id,
  mimeType: null,
});
