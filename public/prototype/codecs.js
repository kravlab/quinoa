// THROWAWAY PROTOTYPE. Which codecs this device can encode to and play back.

/**
 * What the picture may be encoded to, best first. `codecs` are tried in turn;
 * `libav` is FFmpeg's name of the codec, for the muxer.
 */
const VIDEO_CANDIDATES = [
  {
    name: "H.264",
    libav: "h264",
    container: "mp4",
    codecs: ["avc1.640028", "avc1.4d0028", "avc1.42e028"],
    extra: { avc: { format: "avc" } },
  },
  { name: "VP9", libav: "vp9", container: "mp4", codecs: ["vp09.00.40.08"] },
  { name: "VP8", libav: "vp8", container: "webm", codecs: ["vp8"] },
  { name: "AV1", libav: "av1", container: "mp4", codecs: ["av01.0.08M.08"] },
];

/** What the sound may be encoded to, best first. */
const AUDIO_CANDIDATES = [
  {
    name: "AAC",
    libav: "aac",
    container: "mp4",
    codecs: ["mp4a.40.2"],
    extra: { aac: { format: "aac" } },
  },
  { name: "Opus", libav: "opus", container: "mp4", codecs: ["opus"] },
];

/** Hardware of every codec first, then software; the last leaves it open. */
const ACCELERATIONS = ["prefer-hardware", "prefer-software", "no-preference"];

/** An encoder that has not answered by then is taken as broken. */
const PROBE_TIMEOUT_MS = 6000;

export const SAMPLE_RATE = 48000;
const AUDIO_BITRATE = 160_000;

/** The MIME type that MediaSource is asked for. */
export function mimeOf(kind, candidate, codec) {
  return `${kind}/${candidate.container}; codecs="${codec}"`;
}

/** The MIME types of all candidates that MediaSource can play; for the page. */
export function playableTypes() {
  const typesOf = (kind, candidates) =>
    candidates.flatMap((candidate) =>
      candidate.codecs.map((codec) => mimeOf(kind, candidate, codec)),
    );
  return [
    ...typesOf("video", VIDEO_CANDIDATES),
    ...typesOf("audio", AUDIO_CANDIDATES),
  ].filter((type) => MediaSource.isTypeSupported(type));
}

/** Resolves with `promise`, or rejects when it takes too long. */
function withTimeout(promise, milliseconds) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`no answer in ${milliseconds} ms`)),
      milliseconds,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Encodes `input` with a new encoder of `Encoder` and resolves with the decoder
 * configuration that came with the first chunk.
 */
async function encodeOne(Encoder, config, input, options) {
  let encoder;
  try {
    const failed = new Promise((_, reject) => {
      encoder = new Encoder({
        output(chunk, metadata) {
          encoder.decoderConfig ??= metadata?.decoderConfig;
        },
        error: reject,
      });
    });
    encoder.configure(config);
    encoder.encode(input, options);
    await withTimeout(
      Promise.race([encoder.flush(), failed]),
      PROBE_TIMEOUT_MS,
    );
    if (!encoder.decoderConfig) throw new Error("no output");
    return encoder.decoderConfig;
  } finally {
    input.close();
    if (encoder && encoder.state !== "closed") encoder.close();
  }
}

/** The colours of a standard-definition picture, as its frames are labelled. */
export const SD_COLOURS = {
  primaries: "smpte170m",
  transfer: "smpte170m",
  matrix: "smpte170m",
  fullRange: false,
};

/** A grey frame of the given size. */
function greyFrame(width, height) {
  const data = new Uint8Array((width * height * 3) / 2).fill(128);
  return new VideoFrame(data, {
    format: "I420",
    codedWidth: width,
    codedHeight: height,
    timestamp: 0,
    duration: 40_000,
    colorSpace: SD_COLOURS,
  });
}

/** A quarter of a second of silence. */
function silence() {
  const numberOfFrames = SAMPLE_RATE / 4;
  return new AudioData({
    format: "f32",
    sampleRate: SAMPLE_RATE,
    numberOfChannels: 2,
    numberOfFrames,
    timestamp: 0,
    data: new Float32Array(numberOfFrames * 2),
  });
}

/**
 * The first of `candidates` that the device supports, plays and truly encodes.
 * Throws with the reason of each refusal when there is none.
 */
async function choose(kind, candidates, accelerations, request) {
  const refused = [];
  for (const hardwareAcceleration of accelerations) {
    for (const candidate of candidates) {
      if (request.only && candidate.libav !== request.only) continue;
      for (const codec of candidate.codecs) {
        const mime = mimeOf(kind, candidate, codec);
        const label = [candidate.name, codec, hardwareAcceleration]
          .filter(Boolean)
          .join(" ");
        if (!request.playable.includes(mime)) {
          refused.push(`${label}: not playable`);
          continue;
        }
        const config = {
          codec,
          ...request.config,
          ...candidate.extra,
          ...(hardwareAcceleration ? { hardwareAcceleration } : {}),
        };
        try {
          const { supported } = await request.Encoder.isConfigSupported(config);
          if (!supported) throw new Error("not supported");
          const { codec: made } = await encodeOne(
            request.Encoder,
            config,
            request.sample(),
            request.options,
          );
          const { name, libav, container } = candidate;
          return {
            name,
            libav,
            container,
            config,
            label,
            mime: mimeOf(kind, candidate, made),
            refused,
          };
        } catch (error) {
          refused.push(`${label}: ${error.message}`);
        }
      }
    }
  }
  throw new Error(`No usable ${kind} encoder. ${refused.join("; ")}`);
}

/** Chooses the encoder of the picture for frames of this size. */
export function chooseVideo({ width, height, fps, playable, only }) {
  return choose("video", VIDEO_CANDIDATES, ACCELERATIONS, {
    Encoder: VideoEncoder,
    playable,
    only,
    config: {
      width,
      height,
      framerate: fps,
      bitrate: Math.round(width * height * fps * (width > 400 ? 0.25 : 0.35)),
      latencyMode: "quality",
    },
    sample: () => greyFrame(width, height),
    options: { keyFrame: true },
  });
}

/** Chooses the encoder of the sound. */
export function chooseAudio({ playable, only }) {
  return choose("audio", AUDIO_CANDIDATES, [undefined], {
    Encoder: AudioEncoder,
    playable,
    only,
    config: {
      sampleRate: SAMPLE_RATE,
      numberOfChannels: 2,
      bitrate: AUDIO_BITRATE,
    },
    sample: silence,
  });
}
