// The sound that a `<video>` plays, in pieces, for the helpers that listen to it. This
// works for a muted element and without a user gesture, as the tests need it.

/** What TypeScript does not know yet: the sound of a media track in pieces. */
declare const MediaStreamTrackProcessor: new (init: {
  track: MediaStreamTrack;
  maxBufferSize: number;
}) => { readonly readable: ReadableStream<AudioData> };

/** Chrome gives what an element plays as a stream, which TypeScript does not know. */
type Capturable = HTMLVideoElement & { captureStream(): MediaStream };

/**
 * More pieces than are ever waiting: one that is dropped as nobody takes it would break
 * the waves and make the sound shorter.
 */
const KEPT_PIECES = 1000;

/** The sound of a playing element, as it is taken. */
export interface HeardSound {
  readonly reader: ReadableStreamDefaultReader<AudioData>;
  /** Ends the taking of it. */
  stop(): Promise<void>;
}

/** Takes what `video` lets be heard from now on. Throws when it has no sound. */
export function takeSound(video: HTMLVideoElement): HeardSound {
  const [track] = (video as Capturable).captureStream().getAudioTracks();
  if (!track) throw new Error("The video has no sound.");
  const pieces = new MediaStreamTrackProcessor({
    track,
    maxBufferSize: KEPT_PIECES,
  });
  const reader = pieces.readable.getReader();
  return {
    reader,
    async stop() {
      await reader.cancel();
      track.stop();
    },
  };
}
