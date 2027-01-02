// The way of a sound that the browser can decode (D10): its packets stay as they are.
import type { OnFragment, TrackWriter } from "./fragment-writer.ts";
import type { LibAv, Pointer } from "./libav.ts";
import { openWriter } from "./repackaged-writer.ts";
import type { Repackaging } from "./repackaging.ts";
import { soundPiecesOf, type SoundPieces } from "./sound-pieces.ts";
import { takeOut, type StoredPacket } from "./stored-packet.ts";
import { noteReach, type PathStart, type TrackPath } from "./track-path.ts";
import { WaitingSound } from "./waiting-sound.ts";

/** Seconds of sound before the position, from which a decoder gets going. */
const LEAD = 0.1;

/**
 * Seconds that a packet may be away from the end of the one before without a hole or an
 * overlap being taken for one. Files round their times, and the ear does not notice.
 */
const MOST_AWAY = 0.04;

/** Seconds at which a packet is heard; null when the file does not tell. */
const timeOf = ({ shownAt, decodedAt }: StoredPacket) => shownAt ?? decodedAt;

/** The sound from the position `from` on. */
export class RepackagedSound implements TrackPath {
  readonly #libav: LibAv;
  readonly #repackaging: Repackaging;
  readonly #pieces: SoundPieces;
  /** Where the track starts. */
  readonly #start: number;
  readonly #onFragment: OnFragment;
  #writer: TrackWriter | null = null;
  readonly #packets = new WaitingSound<StoredPacket>();
  /** Where the last packet of the file ends; null while no time is known. */
  #told: number | null = null;
  /** The end of what is written; null before there is anything. */
  #next: number | null = null;
  /** The picture tells it: a sound may well start later. */
  readonly startsAt: null = null;
  reached: number;

  /** Starts nothing before packets come. */
  constructor(repackaging: Repackaging, start: PathStart) {
    const { stream, header } = repackaging;
    this.#repackaging = repackaging;
    this.#libav = start.libav;
    this.#pieces = soundPiecesOf(stream.codec, header, stream.sampleRate!);
    this.#start = Math.max(0, start.from - LEAD);
    this.#onFragment = start.onFragment;
    this.reached = start.from;
  }

  /** The index of the stream in the file. */
  get index(): number {
    return this.#repackaging.index;
  }

  /** Keeps the packets until it is known that the file was entered early enough. */
  async take(packets: readonly Pointer[]): Promise<void> {
    const { origin } = this.#repackaging;
    for (const packet of await takeOut(this.#libav, packets, origin)) {
      this.#packets.add(packet, timeOf(packet));
    }
  }

  /** Forgets the packets. */
  async restart(): Promise<void> {
    this.#packets.clear();
  }

  /** Writes the packets that are due, and silence where the file has none. */
  async convert(end: boolean, others: number, limit: number): Promise<boolean> {
    // At once: the element loads nothing before it knows of every track.
    this.#writer ??= await openWriter(
      this.#libav,
      this.#repackaging.stream,
      this.#start,
      noteReach(this, this.#onFragment),
    );
    const due = this.#packets.due(end, others, limit);
    for (const packet of due.packets) await this.#write(packet);
    await this.#silenceTo(due.silenceTo);
    if (due.isLast) await this.#writer.finish();
    return due.isLast;
  }

  /** Gives what a packet brings; also of those not written, as later ones may need it. */
  #contentOf(packet: StoredPacket, length: number): Uint8Array<ArrayBuffer> {
    const time = timeOf(packet) ?? this.#told;
    if (this.#told !== null && Math.abs(time! - this.#told) > MOST_AWAY) {
      this.#pieces.cut();
    }
    this.#told = time === null ? null : time + length;
    return this.#pieces.next(packet.data);
  }

  /** Writes a packet, unless it is over before the start or was heard already. */
  async #write(packet: StoredPacket): Promise<void> {
    const exact = this.#pieces.secondsOf(packet.data);
    const length = exact ?? packet.length;
    const data = this.#contentOf(packet, length);
    const time = timeOf(packet) ?? this.#next;
    if (time === null || time + length <= this.#start) return;
    if (this.#next !== null && time < this.#next - MOST_AWAY) return;
    // Nothing in it is whole.
    if (exact === 0) return;
    if (time > (this.#next ?? this.#start) + MOST_AWAY) {
      await this.#silenceUntil(time);
    }
    // One right behind the other, as the browser plays them, if the file tells how long
    // they are. So the sound is never further away from its time than `MOST_AWAY`.
    await this.#add(data, exact === null ? time : (this.#next ?? time), length);
  }

  /** Fills the hole that ends at `time` as well as whole pieces do. */
  async #silenceUntil(time: number): Promise<void> {
    const { silence } = this.#pieces;
    if (!silence) return;
    const { data, seconds } = silence;
    if (this.#next === null) {
      // Nothing is before it, so it can end just there.
      const count = Math.ceil((time - this.#start) / seconds);
      this.#next = time - count * seconds;
    }
    const count = Math.round((time - this.#next) / seconds);
    for (let piece = 0; piece < count; piece += 1) {
      await this.#add(data, this.#next, seconds);
    }
  }

  /** Writes silence up to `time`, for a file that has no sound for a while. */
  async #silenceTo(time: number): Promise<void> {
    if (time > (this.#next ?? this.#start)) await this.#silenceUntil(time);
  }

  /** Writes what is heard from `time` on. */
  async #add(
    data: Uint8Array<ArrayBuffer>,
    time: number,
    length: number,
  ): Promise<void> {
    this.#next = time + length;
    await this.#writer!.add({ data, isKey: true, time, length });
  }

  /** Frees the muxer. */
  async close(): Promise<void> {
    await this.#writer?.close();
  }
}
