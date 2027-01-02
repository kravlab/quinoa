// The buffers of Media Source Extensions as a test watches and limits them.
import { onTestFinished } from "vitest";

/** Seconds up to which `video` has something to play. */
export const bufferedEnd = ({ buffered }: HTMLVideoElement): number =>
  buffered.length > 0 ? buffered.end(buffered.length - 1) : 0;

/**
 * Until the test is over, has every buffer be full once it holds more than `seconds`.
 * Returns what tells how often one was.
 */
export function makeFullAt(seconds: number): () => number {
  let count = 0;
  const { appendBuffer } = SourceBuffer.prototype;
  SourceBuffer.prototype.appendBuffer = function (bytes) {
    const { buffered } = this;
    let held = 0;
    for (let index = 0; index < buffered.length; index += 1) {
      held += buffered.end(index) - buffered.start(index);
    }
    if (held > seconds) {
      count += 1;
      throw new DOMException("It is full.", "QuotaExceededError");
    }
    appendBuffer.call(this, bytes);
  };
  onTestFinished(() => {
    SourceBuffer.prototype.appendBuffer = appendBuffer;
  });
  return () => count;
}

/** The buffers that are made from now on until the test is over. */
export function collectBuffers(): readonly SourceBuffer[] {
  const buffers: SourceBuffer[] = [];
  const { addSourceBuffer } = MediaSource.prototype;
  MediaSource.prototype.addSourceBuffer = function (type) {
    const buffer = addSourceBuffer.call(this, type);
    buffers.push(buffer);
    return buffer;
  };
  onTestFinished(() => {
    MediaSource.prototype.addSourceBuffer = addSourceBuffer;
  });
  return buffers;
}
