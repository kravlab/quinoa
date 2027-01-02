// How late the sound comes out of an encoder and its decoder. No platform tells it
// reliably, so it is measured with the very encoder that is used.
import { CHANNELS, SAMPLE_RATE } from "./sound-decoder.ts";

/** The test sound: where its sweep starts, how long that is, and its length in all. */
const SWEEP_AT = SAMPLE_RATE / 4;
const SWEEP_LENGTH = SAMPLE_RATE / 20;
const LENGTH = SAMPLE_RATE / 2;

/** The sweep goes up from the first to the second of these, in Hz. */
const SWEEP_HERTZ = [200, 6000] as const;

/** The longest delay that is looked for, in samples; that of AAC is about 2112. */
const LONGEST_DELAY = 6000;

/** A tone that gets higher, which is like itself at no other place. */
const SWEEP = Float32Array.from({ length: SWEEP_LENGTH }, (_, at) => {
  const seconds = at / SAMPLE_RATE;
  const [from, to] = SWEEP_HERTZ;
  const rise = (to - from) / (SWEEP_LENGTH / SAMPLE_RATE);
  const turns = from * seconds + (rise * seconds * seconds) / 2;
  return Math.sin(2 * Math.PI * turns) / 2;
});

/** The sound to encode for `delayOf`: silence with a sweep in it. */
export function testSound(): AudioData {
  const samples = new Float32Array(LENGTH * CHANNELS);
  SWEEP.forEach((sample, at) => {
    const start = (SWEEP_AT + at) * CHANNELS;
    samples.fill(sample, start, start + CHANNELS);
  });
  return new AudioData({
    format: "f32",
    sampleRate: SAMPLE_RATE,
    numberOfChannels: CHANNELS,
    numberOfFrames: LENGTH,
    timestamp: 0,
    data: samples,
  });
}

/** Adds the left channel of `sound` to `heard` at the place of its timestamp. */
function collect(sound: AudioData, heard: Float32Array): void {
  const samples = new Float32Array(sound.numberOfFrames);
  sound.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
  const start = Math.round((sound.timestamp / 1e6) * SAMPLE_RATE);
  samples.forEach((sample, index) => {
    const at = start + index;
    if (at >= 0 && at < heard.length) heard[at] = sample;
  });
  sound.close();
}

/**
 * Seconds by which the sweep of `testSound` is late in what a decoder makes of
 * `chunks`. Rejects when the decoder fails or the sweep is not found.
 */
export async function delayOf(
  config: AudioDecoderConfig,
  chunks: readonly EncodedAudioChunk[],
): Promise<number> {
  const heard = new Float32Array(LENGTH + LONGEST_DELAY);
  let failure: DOMException | null = null;
  const decoder = new AudioDecoder({
    output: (sound) => collect(sound, heard),
    error: (error) => {
      failure = error;
    },
  });
  decoder.configure(config);
  for (const chunk of chunks) decoder.decode(chunk);
  await decoder.flush();
  if (failure) throw failure;
  decoder.close();
  let best = { delay: 0, likeness: 0 };
  for (let delay = 0; delay < LONGEST_DELAY; delay += 1) {
    const likeness = SWEEP.reduce(
      (sum, sample, at) => sum + sample * (heard[SWEEP_AT + delay + at] ?? 0),
      0,
    );
    if (likeness > best.likeness) best = { delay, likeness };
  }
  if (best.likeness === 0) throw new Error("The encoded sound is silent.");
  return best.delay / SAMPLE_RATE;
}
