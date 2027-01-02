// Which Audio track of a fixture is heard: its Audio tracks are different tones
// (QA-24). This works for a muted element and without a user gesture, as the tests
// need it.
import type { Tone } from "./tone.ts";

export type { Tone };

/** What TypeScript does not know yet: the sound of a media track in pieces. */
declare const MediaStreamTrackProcessor: new (init: {
  track: MediaStreamTrack;
}) => { readonly readable: ReadableStream<AudioData> };

/** Chrome gives what an element plays as a stream, which TypeScript does not know. */
type Capturable = HTMLVideoElement & { captureStream(): MediaStream };

/** Enough of the sound to tell the tones apart: 44 waves of the lower one. */
const HEARD_MS = 100;

/** Longer than the silence that every stream begins with. */
const SILENT_MS = 1000;

/** How many waves begin in `piece`. */
function wavesIn(piece: AudioData): number {
  const samples = new Float32Array(piece.numberOfFrames);
  piece.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
  return samples.filter((sample, at) => sample >= 0 && samples[at - 1]! < 0)
    .length;
}

/**
 * The tone that a playing `video` lets be heard from now on; null when all of its
 * sound is silence.
 */
export async function heardTone(video: HTMLVideoElement): Promise<Tone | null> {
  const hertz = await heardHertz(video);
  if (hertz === null) return null;
  // Halfway between the two on the scale the ear has.
  return hertz < 880 ? 440 : 1760;
}

/**
 * The waves a second in the sound of a playing `video` from now on, which is the
 * frequency of a single tone; null when all of its sound is silence.
 */
export async function heardHertz(
  video: HTMLVideoElement,
): Promise<number | null> {
  const stream = (video as Capturable).captureStream();
  const [track] = stream.getAudioTracks();
  if (!track) throw new Error("The video has no sound.");
  const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
  let waves = 0;
  let heardMs = 0;
  let silentMs = 0;
  while (heardMs < HEARD_MS && silentMs < SILENT_MS) {
    const { value, done } = await reader.read();
    if (done) break;
    const count = wavesIn(value);
    if (count > 0) {
      waves += count;
      heardMs += value.duration / 1000;
    } else {
      silentMs += value.duration / 1000;
    }
    value.close();
  }
  await reader.cancel();
  track.stop();
  return heardMs < HEARD_MS ? null : (waves / heardMs) * 1000;
}
