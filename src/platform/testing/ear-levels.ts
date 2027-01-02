// How loud each of several tones is in the left and in the right ear. This works for a
// muted element and without a user gesture, as the tests need it.

/** What TypeScript does not know yet: the sound of a media track in pieces. */
declare const MediaStreamTrackProcessor: new (init: {
  track: MediaStreamTrack;
  maxBufferSize: number;
}) => { readonly readable: ReadableStream<AudioData> };

/** Chrome gives what an element plays as a stream, which TypeScript does not know. */
type Capturable = HTMLVideoElement & { captureStream(): MediaStream };

/** Seconds that are measured: whole waves of every tone that is a multiple of 2 Hz. */
const HEARD_SECONDS = 0.5;

/** What one ear hears. */
export interface Ear {
  /** The height of the waves of each tone asked for, where 1 is the loudest there is. */
  readonly levels: readonly number[];
  /** The farthest that the sound goes from 0. */
  readonly peak: number;
}

/** The height of the waves of `hertz` in `samples`. */
function levelOf(
  samples: Float32Array,
  sampleRate: number,
  hertz: number,
): number {
  const step = (2 * Math.PI * hertz) / sampleRate;
  let across = 0;
  let along = 0;
  samples.forEach((sample, at) => {
    across += sample * Math.sin(at * step);
    along += sample * Math.cos(at * step);
  });
  return (2 * Math.hypot(across, along)) / samples.length;
}

/**
 * What the ears hear of a playing `video` from now on, of tones of these frequencies.
 * Rejects when its sound is not stereo.
 */
export async function heardByEars(
  video: HTMLVideoElement,
  tones: readonly number[],
): Promise<{ left: Ear; right: Ear }> {
  const [track] = (video as Capturable).captureStream().getAudioTracks();
  if (!track) throw new Error("The video has no sound.");
  // A piece that is dropped as nobody takes it would break the waves.
  const pieces = new MediaStreamTrackProcessor({ track, maxBufferSize: 1000 });
  const reader = pieces.readable.getReader();
  const sides: [number[], number[]] = [[], []];
  let sampleRate = 0;
  let isHeard = false;
  while (!isHeard || sides[0].length < HEARD_SECONDS * sampleRate) {
    const { value, done } = await reader.read();
    if (done) throw new Error("The sound has ended too early.");
    ({ sampleRate } = value);
    for (const [planeIndex, samples] of sides.entries()) {
      const piece = new Float32Array(value.numberOfFrames);
      value.copyTo(piece, { planeIndex, format: "f32-planar" });
      // Every stream begins with silence.
      isHeard ||= piece.some((sample) => sample !== 0);
      if (isHeard) samples.push(...piece);
    }
    value.close();
  }
  await reader.cancel();
  track.stop();
  const [left, right] = sides.map((samples): Ear => {
    const heard = Float32Array.from(
      samples.slice(0, HEARD_SECONDS * sampleRate),
    );
    return {
      levels: tones.map((hertz) => levelOf(heard, sampleRate, hertz)),
      peak: heard.reduce((most, one) => Math.max(most, Math.abs(one)), 0),
    };
  });
  return { left: left!, right: right! };
}
