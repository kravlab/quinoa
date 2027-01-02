// How long a sound is heard before silence comes, to a few samples. The short clips have
// a tone for two seconds (scripts/old-video-fixtures.ts).
import { takeSound } from "./sound-track.ts";

/** The tone is louder than this; what an encoder leaves of silence is not. */
const LOUD = 0.02;

/** Seconds without a loud sample that are silence, and not the middle of a wave. */
const QUIET_SECONDS = 0.02;

/** No tone is heard for as many seconds. */
const LONGEST_SECONDS = 5;

/**
 * Seconds from the first sound that is heard once `play` is called on the paused `video`
 * to the end of it, or of a later one if `sounds` is their number: the silence between
 * them counts as well. Rejects when that end does not come.
 */
export async function secondsOfSound(
  video: HTMLVideoElement,
  play: () => Promise<void>,
  sounds = 1,
): Promise<number> {
  const { reader, stop } = takeSound(video);
  await play();
  let start: number | null = null;
  let last = 0;
  let isSilent = true;
  let heard = 0;
  let at = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const { sampleRate } = value;
      const samples = new Float32Array(value.numberOfFrames);
      value.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
      value.close();
      for (const sample of samples) {
        at += 1;
        if (Math.abs(sample) > LOUD) {
          start ??= at;
          last = at;
          isSilent = false;
        } else if (!isSilent && at - last > QUIET_SECONDS * sampleRate) {
          isSilent = true;
          heard += 1;
          if (heard === sounds) return (last - start!) / sampleRate;
        }
      }
      if (at > LONGEST_SECONDS * sampleRate) break;
    }
  } finally {
    await stop();
  }
  throw new Error("The sound did not become silent.");
}

/** What is heard for a while. Times are in seconds from the first sound on. */
export interface HeardSounds {
  /** Where each sound starts and ends, with silence between them. */
  readonly spans: readonly (readonly [from: number, to: number])[];
  /** The farthest that the sound goes from 0. */
  readonly peak: number;
}

/**
 * The sounds of the first `seconds` from the first one on that is heard once `play` is
 * called on the paused `video`.
 */
export async function soundsIn(
  video: HTMLVideoElement,
  play: () => Promise<void>,
  seconds: number,
): Promise<HeardSounds> {
  const { reader, stop } = takeSound(video);
  await play();
  const spans: [number, number][] = [];
  let peak = 0;
  let at = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const { sampleRate } = value;
    const samples = new Float32Array(value.numberOfFrames);
    value.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
    value.close();
    for (const sample of samples) {
      if (spans.length > 0) at += 1 / sampleRate;
      if (Math.abs(sample) <= LOUD) continue;
      peak = Math.max(peak, Math.abs(sample));
      const last = spans.at(-1);
      if (last && at - last[1] <= QUIET_SECONDS) last[1] = at;
      else spans.push([at, at]);
    }
    if (at > seconds) break;
  }
  await stop();
  return { spans, peak };
}
