// The way of a sound that the browser cannot decode: decoded, mixed to stereo and
// encoded again.
import { EncodedTrack } from "./encoded-track.ts";
import type { EncoderChoice } from "./encoder-choice.ts";
import type { OnFragment } from "./fragment-writer.ts";
import type { LibAv, Pointer } from "./libav.ts";
import {
  CHANNELS,
  SAMPLE_RATE,
  type Sound,
  type SoundDecoder,
} from "./sound-decoder.ts";
import type { TrackPath } from "./track-path.ts";
import { WaitingSound } from "./waiting-sound.ts";

/** Pieces that may wait in the encoder. */
const MOST_WAITING = 40;

/** The sound from the position `from` on. */
export class SoundPath implements TrackPath {
  readonly #libav: LibAv;
  readonly #decoder: SoundDecoder;
  readonly #track: EncodedTrack<AudioEncoder>;
  readonly #from: number;
  /** Packets that wait to be decoded. */
  readonly #packets = new WaitingSound<Pointer>();
  /** The picture tells it: a sound may well start later. */
  readonly startsAt: null = null;
  reached: number;

  /** Starts the encoder. */
  constructor(parts: {
    libav: LibAv;
    decoder: SoundDecoder;
    choice: EncoderChoice<AudioEncoderConfig>;
    from: number;
    onFragment: OnFragment;
    onEncoded: () => void;
  }) {
    const { libav, choice, from, onFragment, onEncoded } = parts;
    this.#libav = libav;
    this.#decoder = parts.decoder;
    this.#from = from;
    this.reached = from;
    this.#track = new EncodedTrack({
      ...{ libav, choice, from, onEncoded },
      stream: { sampleRate: SAMPLE_RATE },
      onFragment: (bytes, to, keyframes) => {
        this.reached = to;
        onFragment(bytes, to, keyframes);
      },
      start: (init) => {
        const encoder = new AudioEncoder(init);
        encoder.configure(choice.config);
        return encoder;
      },
    });
  }

  /** The index of the stream in the file. */
  get index(): number {
    return this.#decoder.index;
  }

  /** Keeps the packets until it is known that the file was entered early enough. */
  async take(packets: readonly Pointer[]): Promise<void> {
    for (const packet of packets) {
      this.#packets.add(packet, await this.#decoder.timeOf(packet));
    }
  }

  /** Forgets the packets, and has the decoder start anew. */
  async restart(): Promise<void> {
    await this.#freePackets();
    await this.#decoder.restart(this.#from);
  }

  /** Encodes what was taken in, as far as it is due. */
  async convert(end: boolean, others: number, limit: number): Promise<boolean> {
    const due = this.#packets.due(end, others, limit);
    await this.#encode(await this.#decoder.decode(due.packets, due.isLast));
    await this.#encode(await this.#decoder.silenceTo(due.silenceTo));
    await this.#track.write(due.isLast);
    return due.isLast;
  }

  /** Hands stereo to the encoder. */
  async #encode(sounds: readonly Sound[]): Promise<void> {
    for (const { samples, time } of sounds) {
      await this.#track.room(MOST_WAITING);
      const data = new AudioData({
        format: "f32",
        sampleRate: SAMPLE_RATE,
        numberOfChannels: CHANNELS,
        numberOfFrames: samples.length / CHANNELS,
        timestamp: Math.round(time * 1e6),
        data: samples,
      });
      this.#track.encoder.encode(data);
      data.close();
    }
  }

  /** Frees the packets that nobody decodes. */
  async #freePackets(): Promise<void> {
    for (const packet of this.#packets.clear()) {
      await this.#libav.av_packet_free_js(packet);
    }
  }

  /** Frees the encoder and the muxer. */
  async close(): Promise<void> {
    await this.#freePackets();
    await this.#track.close();
  }
}
