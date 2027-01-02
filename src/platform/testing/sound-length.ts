// How long a sound is heard before silence comes, to a few samples. The short clips have
// a tone for two seconds (scripts/old-video-fixtures.ts).

/** What TypeScript does not know yet: the sound of a media track in pieces. */
declare const MediaStreamTrackProcessor: new (init: {
  track: MediaStreamTrack;
  maxBufferSize: number;
}) => { readonly readable: ReadableStream<AudioData> };

/** Chrome gives what an element plays as a stream, which TypeScript does not know. */
type Capturable = HTMLVideoElement & { captureStream(): MediaStream };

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
  const [track] = (video as Capturable).captureStream().getAudioTracks();
  if (!track) throw new Error("The video has no sound.");
  // A piece that is dropped as nobody takes it would make the sound shorter.
  const pieces = new MediaStreamTrackProcessor({ track, maxBufferSize: 1000 });
  const reader = pieces.readable.getReader();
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
    await reader.cancel();
    track.stop();
  }
  throw new Error("The sound did not become silent.");
}
