// Gives each packet of a picture both of its times: when it is decoded and when it is
// shown, which differ as some pictures are made from later ones. Matroska tells only the
// second, and AVI only the first.
import type { StoredPacket } from "./stored-packet.ts";

/** A picture with both of its times, in seconds from the start of the video. */
export interface TimedPicture {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly isKey: boolean;
  readonly time: number;
  readonly decodeTime: number;
  readonly length: number;
}

/** No codec lets a picture be overtaken by more others than this. */
const MOST_OVERTAKING = 16;

/**
 * Seconds that a made-up time of decoding is early, as no picture may be decoded after
 * it is shown. Less than `TIMESTAMP_SHIFT`, which keeps the times above 0.
 */
const DECODED_EARLIER = 0.9;

/** A picture that waits for one of its times. */
interface Waiting {
  readonly picture: StoredPacket;
  /** Where it is in the order of being shown. */
  readonly rank: number;
  /** When it is shown, once that is known. */
  time: number | null;
}

/** Takes the packets of one stream in their order, and gives them out in the same. */
export class PictureOrder {
  /** Tells the order of being shown from the content of a packet. */
  readonly #rankOf: (data: Uint8Array) => number;
  /** In the order of decoding. */
  #waiting: Waiting[] = [];
  /** The ones whose place in the other order is not given away, in that order. */
  #ranked: Waiting[] = [];
  /** The times of decoding that no picture has got as its time of being shown. */
  #times: number[] = [];
  /** The end of the last picture, for one that has no time at all. */
  #next = 0;
  /**
   * Whether the file tells when pictures are shown, and when they are decoded, as the
   * first one shows. FFmpeg guesses the second for some of the later ones, which would
   * not fit to the times that the others get here.
   */
  #isTold: boolean | null = null;
  #isDecodingTold = false;

  /** `rankOf` is asked about each packet of a file that does not tell when it is shown. */
  constructor(rankOf: (data: Uint8Array) => number) {
    this.#rankOf = rankOf;
  }

  /** Takes the next picture, and gives those that have both times now. */
  add(picture: StoredPacket): TimedPicture[] {
    const { data, decodedAt, length } = picture;
    if (this.#isTold === null) {
      this.#isTold = picture.shownAt !== null;
      this.#isDecodingTold = this.#isTold && decodedAt !== null;
    }
    const at = decodedAt ?? picture.shownAt ?? this.#next;
    this.#next = at + length;
    const time = this.#isTold ? (picture.shownAt ?? at) : null;
    if (time !== null && this.#isDecodingTold) {
      return [timed(picture, time, at)];
    }
    const rank = time ?? this.#rankOf(data);
    const waiting = { picture, rank, time };
    this.#waiting.push(waiting);
    const after = this.#ranked.findLastIndex((other) => other.rank <= rank);
    this.#ranked.splice(after + 1, 0, waiting);
    if (time === null) this.#times.push(at);
    return this.#give(MOST_OVERTAKING);
  }

  /** Gives the last ones, as none comes after them. */
  finish(): TimedPicture[] {
    return this.#give(0);
  }

  /** Gives out the pictures that `most` later ones at least have been seen for. */
  #give(most: number): TimedPicture[] {
    const given: TimedPicture[] = [];
    while (this.#waiting.length > most) {
      const first = this.#waiting.shift()!;
      const { picture } = first;
      if (this.#isTold) {
        // Decoded at the times of being shown, one after another.
        const earliest = this.#ranked.shift()!.rank - DECODED_EARLIER;
        given.push(timed(picture, first.rank, earliest));
        continue;
      }
      // Shown at the times of decoding, in their own order.
      while (first.time === null) {
        this.#ranked.shift()!.time = this.#times.shift()!;
      }
      const at = picture.decodedAt ?? first.time;
      given.push(timed(picture, first.time, at - DECODED_EARLIER));
    }
    return given;
  }
}

/** `picture` with its times. */
function timed(
  { data, isKey, length }: StoredPacket,
  time: number,
  decodeTime: number,
): TimedPicture {
  return { data, isKey, length, time, decodeTime };
}
