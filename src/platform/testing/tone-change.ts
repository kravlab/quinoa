// Where the sound of the clock clip goes from its low tone to its high one, to a few
// samples (scripts/old-video-fixtures.ts).

/** What TypeScript does not know yet: the sound of a media track in pieces. */
declare const MediaStreamTrackProcessor: new (init: {
  track: MediaStreamTrack;
  maxBufferSize: number;
}) => { readonly readable: ReadableStream<AudioData> };

/** Chrome gives what an element plays as a stream, which TypeScript does not know. */
type Capturable = HTMLVideoElement & { captureStream(): MediaStream };

/** Sound of the clip is louder than this; what an encoder leaves of silence is not. */
const LOUD = 0.02;

/** Waves of the low tone are longer than this, those of the high one shorter. */
const WAVE_SECONDS = 1 / 880;

/** As many short waves in a row are the high tone, and not a flaw in the low one. */
const SHORT_WAVES = 4;

/** No change of the tone has come after as many seconds. */
const LONGEST_SECONDS = 3;

/**
 * Seconds of the low tone that are heard once `play` is called on the paused `video`,
 * before the high one comes. Rejects when that does not come.
 */
export async function secondsOfLowTone(
  video: HTMLVideoElement,
  play: () => Promise<void>,
): Promise<number> {
  const [track] = (video as Capturable).captureStream().getAudioTracks();
  if (!track) throw new Error("The video has no sound.");
  // A piece that is dropped as nobody takes it would make the tone shorter.
  const pieces = new MediaStreamTrackProcessor({ track, maxBufferSize: 1000 });
  const reader = pieces.readable.getReader();
  await play();
  let start: number | null = null;
  let lastWave = 0;
  let shortWaves = 0;
  let change = 0;
  let before = 0;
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
        if (start === null && Math.abs(sample) > LOUD) start = lastWave = at;
        if (start !== null && before < 0 && sample >= 0) {
          const isShort = at - lastWave < WAVE_SECONDS * sampleRate;
          if (isShort && shortWaves === 0) change = lastWave;
          shortWaves = isShort ? shortWaves + 1 : 0;
          lastWave = at;
          if (shortWaves === SHORT_WAVES) return (change - start) / sampleRate;
        }
        before = sample;
      }
      if (at > LONGEST_SECONDS * sampleRate) break;
    }
  } finally {
    await reader.cancel();
    track.stop();
  }
  throw new Error("The high tone was not heard.");
}
