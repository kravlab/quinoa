// The sound of a frame of MP3 may begin in the frames before it, in what those left free.
// A browser that starts at one of them in the middle of a file does not have that, and
// leaves the sound out. So each frame is brought together here with all of its own.
import { joinedBytes } from "./joined-bytes.ts";
import {
  framesIn,
  isNote,
  layoutOf,
  mostBack,
  silentStart,
  startOf,
} from "./mp3-frames.ts";

/** Knows the main data before the next frame of a stream. */
export class Mp3Reservoir {
  /** As much of it as a frame can begin in, since the last place where some is missing. */
  #before = new Uint8Array(0);

  /** Tells that the next frame does not follow on the last one. */
  cut(): void {
    this.#before = new Uint8Array(0);
  }

  /**
   * The frames of the next packet, each with its own main data right behind its side
   * information, for `Mp3Packer`. One that lacks something is silent: a decoder would read
   * something else there, which can be as loud as it gets.
   */
  next(packet: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
    const { frames, lostBefore, lostBehind } = framesIn(packet);
    if (lostBefore) this.cut();
    const whole = frames.flatMap((frame) => this.#nextFrame(frame));
    if (lostBehind) this.cut();
    return joinedBytes(whole);
  }

  /** As `next`, for one frame, in pieces. */
  #nextFrame(frame: Uint8Array): Uint8Array[] {
    if (isNote(frame)) {
      this.cut();
      return [silentStart(frame)];
    }
    const { main, back, length } = layoutOf(frame);
    const start = this.#before.length - back;
    const data = joinedBytes([this.#before, frame.subarray(main)]);
    this.#before = data.slice(-mostBack(frame));
    return start >= 0 && start + length <= data.length
      ? [startOf(frame), data.subarray(start, start + length)]
      : [silentStart(frame)];
  }
}
