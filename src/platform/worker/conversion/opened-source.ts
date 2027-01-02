// Opens a file for Conversion: finds its streams, and decides how each of them gets to
// the page.
import { describeAudioTracks } from "./audio-track-list.ts";
import { AheadReader } from "./ahead-reader.ts";
import type { OpenedFile, TrackKind } from "./conversion-messages.ts";
import { isCover } from "./cover.ts";
import {
  chooseAudioEncoder,
  chooseVideoEncoder,
  type EncoderChoice,
  type IsPlayable,
} from "./encoder-choice.ts";
import { FileInput } from "./file-input.ts";
import type { LibAv, Stream } from "./libav.ts";
import { PictureDecoder } from "./picture-decoder.ts";
import { outputOf, PicturePath } from "./picture-path.ts";
import { RepackagedPicture } from "./repackaged-picture.ts";
import { RepackagedSound } from "./repackaged-sound.ts";
import {
  findRepackaging,
  type Looking,
  type Repackaging,
} from "./repackaging.ts";
import { SoundDecoder } from "./sound-decoder.ts";
import { SoundPath } from "./sound-path.ts";
import { StreamDecoder } from "./stream-decoder.ts";
import type { PathStart, TrackPath } from "./track-path.ts";

/** A stream of the file that is played. */
interface OpenedTrack {
  /** Of its fragments. */
  readonly mimeType: string;
  /** Starts its way to the page from a position on. */
  start(start: PathStart): TrackPath;
}

/** A file that can be played. */
export interface OpenedSource {
  readonly input: FileInput;
  /** `startsAt` is when its first picture is shown, in seconds. */
  readonly picture: OpenedTrack & { readonly startsAt: number };
  /** null for a file that is played without sound. */
  readonly sound: OpenedTrack | null;
  /** What the page is told. */
  readonly opened: OpenedFile;
}

/** A stream that is played, and how it gets to the page. */
interface Found {
  readonly stream: Stream;
  /** null when it is decoded and encoded again. */
  readonly repackaging: Repackaging | null;
}

/**
 * The first of `streams` that can be played: repackaged, or decoded, which
 * `canConvert` is asked about besides.
 */
async function findPlayable(
  looking: Looking,
  kind: TrackKind,
  streams: readonly Stream[],
  canConvert: (stream: Stream) => Promise<boolean>,
): Promise<Found | null> {
  const { libav } = looking;
  for (const stream of streams) {
    const repackaging = await findRepackaging(looking, stream, kind);
    if (repackaging) return { stream, repackaging };
    if (!(await StreamDecoder.canDecode(libav, stream))) continue;
    if (await canConvert(stream)) return { stream, repackaging: null };
  }
  return null;
}

/** Gets the picture ready. */
async function openPicture(
  { libav, input, isPlayable }: Looking,
  { stream, repackaging }: Found,
): Promise<OpenedSource["picture"]> {
  if (repackaging) {
    const { mimeType, first } = repackaging;
    return {
      mimeType,
      startsAt: first?.shownAt ?? first?.decodedAt ?? 0,
      start: (start) => new RepackagedPicture(repackaging, start),
    };
  }
  const decoder = await PictureDecoder.open(libav, stream, input.origin);
  const shape = await decoder.look(input);
  const output = outputOf(shape);
  const choice = await chooseVideoEncoder(output.shape, isPlayable);
  if (!choice) throw new Error("This device has no encoder for the picture.");
  return {
    mimeType: choice.mimeType,
    startsAt: shape.startsAt,
    start: (start) =>
      new PicturePath({ ...start, decoder, output: { ...output, choice } }),
  };
}

/** Gets the sound ready; `choice` encodes it unless it is only repackaged. */
async function openSound(
  { libav, input }: Looking,
  { stream, repackaging }: Found,
  choice: EncoderChoice<AudioEncoderConfig> | null,
): Promise<OpenedTrack | null> {
  if (repackaging) {
    return {
      mimeType: repackaging.mimeType,
      start: (start) => new RepackagedSound(repackaging, start),
    };
  }
  if (!choice) return null;
  const decoder = await SoundDecoder.open(libav, stream, input.origin);
  return {
    mimeType: choice.mimeType,
    start: (start) => new SoundPath({ ...start, decoder, choice }),
  };
}

/** Why a file cannot be opened. */
export class OpenRefusal extends Error {
  readonly reason: "unreadable" | "unsupported";

  /** `cause` is what the browser or FFmpeg told. */
  constructor(reason: "unreadable" | "unsupported", cause: unknown) {
    super(`The file cannot be converted: ${reason}`, { cause });
    this.reason = reason;
  }
}

/**
 * Opens `file`. Rejects with an OpenRefusal when its bytes cannot be read, or when
 * there is no picture that can be repackaged, or decoded and encoded again.
 */
export async function openSource(
  libav: LibAv,
  file: File,
  defaultAudio: readonly number[],
  isPlayable: IsPlayable,
): Promise<OpenedSource> {
  const reader = new AheadReader(file);
  try {
    const input = await FileInput.open(libav, file, reader);
    return await openStreams(libav, input, defaultAudio, isPlayable);
  } catch (cause) {
    throw reader.failure
      ? new OpenRefusal("unreadable", reader.failure.cause)
      : new OpenRefusal("unsupported", cause);
  }
}

/** Opens the streams of `input` that are played, and has it pass over the others. */
async function openStreams(
  libav: LibAv,
  input: FileInput,
  defaultAudio: readonly number[],
  isPlayable: IsPlayable,
): Promise<OpenedSource> {
  /** The streams of a kind, in the order of the file. */
  const ofType = (type: number) =>
    input.streams.filter(({ codec_type }) => codec_type === type);
  const looking: Looking = { libav, input, isPlayable };
  const videoStreams = ofType(libav.AVMEDIA_TYPE_VIDEO);
  const audioStreams = ofType(libav.AVMEDIA_TYPE_AUDIO);
  const defaults = defaultAudio.flatMap(
    (number) => audioStreams[number - 1] ?? [],
  );
  const audioInTurn = [...defaults, ...audioStreams];
  // The first picture may be the cover of the file, and a transport stream may have
  // several programs: the picture is to be of the same one as the sound.
  const best = await input.bestPicture(audioInTurn[0]?.index ?? -1);
  const bestFirst = videoStreams.filter(({ index }) => index === best);
  // Its encoder is chosen later, as that depends on what the pictures are like. A cover
  // does not stand in for a film that cannot be decoded (OPEN-17).
  const video = await findPlayable(
    looking,
    "video",
    [...bestFirst, ...videoStreams],
    async (stream) => !(await isCover(libav, input, stream)),
  );
  if (!video) throw new Error("No picture that can be decoded.");
  /** Stays undefined while no sound needs an encoder, as the search takes time. */
  let choice: EncoderChoice<AudioEncoderConfig> | null | undefined;
  // Without an encoder the picture plays on its own (D9).
  const audio = await findPlayable(looking, "audio", audioInTurn, async () => {
    if (choice === undefined) choice = await chooseAudioEncoder(isPlayable);
    return choice !== null;
  });
  for (const stream of input.streams) {
    if (stream !== video.stream && stream !== audio?.stream) {
      await input.discard(stream);
    }
  }
  input.goAhead();
  const picture = await openPicture(looking, video);
  const sound = audio && (await openSound(looking, audio, choice ?? null));
  const heardAudio = audio ? audioStreams.indexOf(audio.stream) + 1 : null;
  const described = await describeAudioTracks(libav, audioStreams);
  return {
    ...{ input, picture, sound },
    opened: {
      duration: input.duration,
      mimeTypes: {
        video: picture.mimeType,
        audio: sound?.mimeType ?? null,
      },
      audioTracks: described.map((track) => ({
        ...track,
        // Another one cannot be chosen yet.
        playable: track.number === heardAudio,
      })),
      heardAudio,
    },
  };
}
