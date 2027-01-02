// Makes frames of MP3 that browsers decode of those that `Mp3Reservoir` has brought together
// with their own sound: each gets the length that it needs.
import {
  headerFor,
  headerOf,
  layoutOf,
  mostBack,
  setBack,
  silentStart,
} from "./mp3-frames.ts";

/** A frame that waits for the next one, which may have to begin in it. */
interface Held {
  /** Its header and side information. */
  readonly start: Uint8Array;
  /** What of its main data is not in the frame before. */
  readonly data: Uint8Array;
}

/** The longest frame there is for the stream of `frame`. */
function longest(frame: Uint8Array): number {
  let bytes = headerOf(frame, 0)!.bytes;
  for (;;) {
    const longer = headerFor(frame, bytes + 1);
    if (!longer) return bytes;
    ({ bytes } = headerOf(longer, 0)!);
  }
}

/** Packs the frames of one stream. */
export class Mp3Packer {
  #held: Held | null = null;

  /** Takes frames in, and gives those that are ready, which are all but the last. */
  add(frames: Uint8Array): Uint8Array[] {
    const ready: Uint8Array[] = [];
    let at = 0;
    while (at < frames.length) {
      const frame = frames.subarray(at);
      const { main, length } = layoutOf(frame);
      ready.push(...this.#next(frame.subarray(0, main + length), main));
      at += main + length;
    }
    return ready;
  }

  /** Gives the last frame, as none follows. */
  finish(): Uint8Array[] {
    return this.#end(new Uint8Array(0));
  }

  /** Has `frame`, whose main data starts at `main`, wait in the place of the last one. */
  #next(frame: Uint8Array, main: number): Uint8Array[] {
    const room = longest(frame) - main;
    const back = this.#backOf(frame, main, room);
    const isFitting = frame.length - main - back <= room;
    const start = isFitting ? frame.slice(0, main) : silentStart(frame);
    const data = isFitting ? frame.subarray(main) : new Uint8Array(0);
    const begun = isFitting ? back : 0;
    setBack(start, begun);
    const ready = this.#end(data.subarray(0, begun));
    this.#held = { start, data: data.subarray(begun) };
    return ready;
  }

  /**
   * How much of the main data of `frame` goes into the one before: none, so that the frame
   * can be the first that is decoded. Only if the longest frame has no `room` for it, and
   * for as much as the next one may want, it begins where it did in the file, as that has
   * left room for all of them.
   */
  #backOf(frame: Uint8Array, main: number, room: number): number {
    if (frame.length - main + mostBack(frame) <= room) return 0;
    if (!this.#held) return 0;
    const { start, data } = this.#held;
    const free = longest(start) - start.length - data.length;
    return Math.min(layoutOf(frame).back, free);
  }

  /** Gives the frame that waits, with the beginning of the next one at its end. */
  #end(next: Uint8Array): Uint8Array[] {
    if (!this.#held) return [];
    const { start, data } = this.#held;
    this.#held = null;
    const header = headerFor(start, start.length + data.length + next.length)!;
    const frame = new Uint8Array(headerOf(header, 0)!.bytes);
    frame.set(start);
    frame.set(header);
    frame.set(data, start.length);
    frame.set(next, frame.length - next.length);
    return [frame];
  }
}
