// Which encoders this device has for Conversion (D7).
import {
  ACCELERATIONS,
  AUDIO_CANDIDATES,
  mimeTypeOf,
  VIDEO_CANDIDATES,
  type Candidate,
} from "./encoder-candidates.ts";
import { coloursOf, type OutputShape } from "./picture-copies.ts";
import { CHANNELS, SAMPLE_RATE } from "./sound-decoder.ts";
import { delayOf, testSound } from "./sound-delay.ts";
import { streamHeader } from "./stream-header.ts";

/** An encoder that has not answered by then is taken as broken. */
const PROBE_TIMEOUT_MS = 6000;

const AUDIO_BITRATE = 160_000;

/** Bits for a pixel; small pictures need more of them to look as good. */
const BITS_PER_PIXEL = 0.25;
const BITS_PER_SMALL_PIXEL = 0.35;
const SMALL_WIDTH = 400;

/** Whether the browser plays fragments of a type. */
export type IsPlayable = (mimeType: string) => Promise<boolean>;

/** An encoder that was tried on this device. */
export interface EncoderChoice<Config> {
  /** FFmpeg's names of the codec and of the container of its fragments. */
  readonly codec: string;
  readonly container: "mp4" | "webm";
  readonly config: Config;
  readonly mimeType: string;
  /** Seconds by which what it encodes comes out of a decoder too late. */
  readonly delay: number;
}

/** What encoding one input gave. */
interface Probe {
  /** What the codec is called with the profile and level that were really made. */
  readonly made: string;
  readonly delay: number;
}

/** Resolves as `work` does, or rejects when that takes too long. */
async function inTime<T>(work: Promise<T>): Promise<T> {
  let timer = 0;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No answer in ${PROBE_TIMEOUT_MS} ms.`)),
      PROBE_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Takes the error of an encoder on trial, which its `flush` rejects for as well. */
const flushTells = (): void => {};

/** Tries a video encoder on one grey picture. */
async function probeVideo(
  config: VideoEncoderConfig,
  rate: number,
): Promise<Probe> {
  const { width, height } = config;
  let made: string | undefined;
  const encoder = new VideoEncoder({
    output: (_, metadata) => {
      made ??= metadata?.decoderConfig?.codec;
    },
    error: flushTells,
  });
  const picture = new VideoFrame(
    new Uint8Array((width * height * 3) / 2).fill(128),
    {
      format: "I420",
      codedWidth: width,
      codedHeight: height,
      timestamp: 0,
      duration: Math.round(1e6 / rate),
      colorSpace: coloursOf(height),
    },
  );
  try {
    encoder.configure(config);
    encoder.encode(picture, { keyFrame: true });
    await inTime(encoder.flush());
    if (made === undefined) throw new Error("The encoder gave nothing.");
    return { made, delay: 0 };
  } finally {
    picture.close();
    if (encoder.state !== "closed") encoder.close();
  }
}

/** Tries an audio encoder, and measures its delay. */
async function probeAudio(
  config: AudioEncoderConfig,
  codec: string,
): Promise<Probe> {
  const chunks: EncodedAudioChunk[] = [];
  let decoderConfig: AudioDecoderConfig | undefined;
  const encoder = new AudioEncoder({
    output: (chunk, metadata) => {
      chunks.push(chunk);
      decoderConfig ??= metadata?.decoderConfig;
    },
    error: flushTells,
  });
  const sound = testSound();
  try {
    encoder.configure(config);
    encoder.encode(sound);
    await inTime(encoder.flush());
    if (!decoderConfig) throw new Error("The encoder gave nothing.");
    // The same header as in the fragments, as the decoder may go by it.
    const description = streamHeader(codec, decoderConfig, new Uint8Array(0));
    const delay = await inTime(
      delayOf(
        { ...decoderConfig, ...(description && { description }) },
        chunks,
      ),
    );
    return { made: decoderConfig.codec, delay };
  } finally {
    sound.close();
    if (encoder.state !== "closed") encoder.close();
  }
}

/** One encoder to try. */
interface Attempt<Config> {
  readonly candidate: Candidate<Config>;
  readonly config: Config;
}

/**
 * The first of `attempts` whose codec the browser plays and that `probe` passes. Null
 * when there is none.
 */
async function firstThatWorks<Config extends { codec: string }>(
  kind: "video" | "audio",
  attempts: readonly Attempt<Config>[],
  isPlayable: IsPlayable,
  probe: (attempt: Attempt<Config>) => Promise<Probe>,
): Promise<EncoderChoice<Config> | null> {
  for (const attempt of attempts) {
    const { candidate, config } = attempt;
    const { codec, container } = candidate;
    const asked = mimeTypeOf(kind, container, config.codec);
    if (!(await isPlayable(asked))) continue;
    try {
      const { made, delay } = await probe(attempt);
      const mimeType = mimeTypeOf(kind, container, made);
      return { codec, container, config, mimeType, delay };
    } catch {
      // This device has no such encoder, or one that does not work.
    }
  }
  return null;
}

/** Chooses the encoder for pictures of `shape`; null when the device has none. */
export async function chooseVideoEncoder(
  { width, height, rate }: OutputShape,
  isPlayable: IsPlayable,
): Promise<EncoderChoice<VideoEncoderConfig> | null> {
  // A browser without WebCodecs (D9).
  if (!("VideoEncoder" in globalThis)) return null;
  const bits = width > SMALL_WIDTH ? BITS_PER_PIXEL : BITS_PER_SMALL_PIXEL;
  const attempts = ACCELERATIONS.flatMap((hardwareAcceleration) =>
    VIDEO_CANDIDATES.flatMap((candidate) =>
      candidate.profiles.map((codec) => ({
        candidate,
        config: {
          codec,
          ...{ width, height, hardwareAcceleration },
          framerate: rate,
          bitrate: Math.round(width * height * rate * bits),
          latencyMode: "quality" as const,
          ...candidate.extra,
        },
      })),
    ),
  );
  return firstThatWorks("video", attempts, isPlayable, async ({ config }) => {
    const { supported } = await VideoEncoder.isConfigSupported(config);
    if (!supported) throw new Error("The encoder is not supported.");
    return probeVideo(config, rate);
  });
}

/** Chooses the encoder of the sound; null when the device has none. */
export async function chooseAudioEncoder(
  isPlayable: IsPlayable,
): Promise<EncoderChoice<AudioEncoderConfig> | null> {
  if (!("AudioEncoder" in globalThis && "AudioDecoder" in globalThis)) {
    return null;
  }
  const attempts = AUDIO_CANDIDATES.flatMap((candidate) =>
    candidate.profiles.map((codec) => ({
      candidate,
      config: {
        codec,
        sampleRate: SAMPLE_RATE,
        numberOfChannels: CHANNELS,
        bitrate: AUDIO_BITRATE,
        ...candidate.extra,
      },
    })),
  );
  return firstThatWorks(
    "audio",
    attempts,
    isPlayable,
    async ({ config, candidate }) => {
      const { supported } = await AudioEncoder.isConfigSupported(config);
      if (!supported) throw new Error("The encoder is not supported.");
      return probeAudio(config, candidate.codec);
    },
  );
}
