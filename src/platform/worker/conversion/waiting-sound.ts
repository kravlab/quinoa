// The packets of a sound that wait for their turn. A file may have a hole of minutes in
// its sound, or in all of it: the silence there is made only as far ahead of the position
// as anything else, and what comes behind it waits.

/**
 * Seconds that the sound may be behind the picture before silence takes its place: the
 * file may have none for a while, but may also only store it late. A sound that comes as
 * much later than all that is known before waits for the picture to get there. When that
 * has ended it is not heard at all: nobody would wait for it.
 */
const MOST_APART = 5;

/** Seconds of sound that an encoder and an unfinished fragment hold back at most. */
const HELD_BACK = 1;

/** What to make of a sound in one step. */
interface Due<Packet> {
  /** To be heard first. */
  readonly packets: readonly Packet[];
  /** Seconds up to which there is silence if the packets do not get there. */
  readonly silenceTo: number;
  /** Nothing comes after it. */
  readonly isLast: boolean;
}

/** Packets in the order of the file, with the seconds at which they are heard. */
export class WaitingSound<Packet> {
  #waiting: { readonly packet: Packet; readonly time: number | null }[] = [];
  /** When the last packet that was taken out is heard. */
  #heard = -Infinity;

  /** Has `packet` wait; without a `time` it is heard right after the one before. */
  add(packet: Packet, time: number | null): void {
    this.#waiting.push({ packet, time });
  }

  /** Takes out all packets, as nobody hears them. */
  clear(): Packet[] {
    this.#heard = -Infinity;
    return this.#waiting.splice(0).map(({ packet }) => packet);
  }

  /**
   * Takes out what is heard up to about `limit`. `picture` is how far the picture has
   * got, and `end` tells that neither goes on. Behind the last picture there is no limit,
   * as playback waits there for the end of the file.
   */
  due(end: boolean, picture: number, limit: number): Due<Packet> {
    const isBehind = end && picture <= limit;
    const made = limit + HELD_BACK;
    const nearest = isBehind ? Infinity : made;
    const first = this.#waiting.findIndex(
      ({ time }) =>
        time !== null && time > Math.min(nearest, this.#goesOnTo(picture)),
    );
    const count = first < 0 ? this.#waiting.length : first;
    const packets: Packet[] = [];
    for (const { packet, time } of this.#waiting.splice(0, count)) {
      packets.push(packet);
      this.#heard = time ?? this.#heard;
    }
    const next = this.#waiting[0]?.time ?? Infinity;
    // None can come late any more.
    const isKnown = end || next < Infinity;
    return {
      packets,
      silenceTo: Math.min(isKnown ? picture : picture - MOST_APART, made),
      isLast: isBehind && next > this.#goesOnTo(picture),
    };
  }

  /** Up to when the next sound comes without a long hole before it. */
  #goesOnTo(picture: number): number {
    return Math.max(picture, this.#heard) + MOST_APART;
  }
}
