// Decodes the picture of a file, and finds out what the file shows.
import type { FileInput } from "./file-input.ts";
import type { Fraction, LibAv, Pointer, Stream } from "./libav.ts";
import { pixelOfContainer } from "./pixel-shape.ts";
import { StreamDecoder } from "./stream-decoder.ts";

/** Pictures decoded when a file is opened, to count their rate. */
const LOOKED_AT = 10;

/** Pictures a second that are taken for a real rate, and the one taken without any. */
const SLOWEST_RATE = 10;
const FASTEST_RATE = 61;
const USUAL_RATE = 25;

/** A decoded picture inside WASM, which whoever holds it frees. */
export interface Picture {
  readonly pointer: Pointer;
  /** Seconds from the start of the video. */
  readonly time: number;
}

/** What all pictures of a file have in common. */
export interface PictureShape {
  readonly width: number;
  readonly height: number;
  /** Width by height of one pixel. */
  readonly pixel: Fraction;
  /** Pictures a second. */
  readonly rate: number;
  /** Seconds at which the first one is, which may come after the first sound. */
  readonly startsAt: number;
}

/** The pictures of one file. */
export class PictureDecoder {
  readonly #libav: LibAv;
  readonly #decoder: StreamDecoder;
  readonly #stream: Stream;
  #rate = USUAL_RATE;
  /** When the next picture is due, for one without a time of its own. */
  #next = 0;

  /** `open` makes it, as opening the decoder takes time. */
  private constructor(libav: LibAv, decoder: StreamDecoder, stream: Stream) {
    this.#libav = libav;
    this.#decoder = decoder;
    this.#stream = stream;
  }

  /** The index of the stream in the file. */
  get index(): number {
    return this.#stream.index;
  }

  /** Opens the decoder of `stream`; its times count from `origin`. */
  static async open(
    libav: LibAv,
    stream: Stream,
    origin: number,
  ): Promise<PictureDecoder> {
    const decoder = await StreamDecoder.open(libav, stream, origin);
    return new PictureDecoder(libav, decoder, stream);
  }

  /**
   * Decodes the first pictures of `input`, which tell more than the file does.
   * Rejects when there is none. The file has to be sought anew afterwards.
   */
  async look(input: FileInput): Promise<PictureShape> {
    const libav = this.#libav;
    const pictures: Picture[] = [];
    for (let end = false; pictures.length < LOOKED_AT && !end;) {
      const step = await input.read();
      end = step.end;
      for (const [index, packets] of Object.entries(step.packets)) {
        if (Number(index) === this.index) {
          pictures.push(...(await this.decode(packets, end)));
        } else {
          for (const packet of packets) await libav.av_packet_free_js(packet);
        }
      }
      if (end) pictures.push(...(await this.decode([], true)));
    }
    const [first] = pictures;
    const last = pictures.at(-1);
    if (!first || !last) throw new Error("No picture could be decoded.");
    const { pointer } = first;
    const width = await libav.AVFrame_width(pointer);
    const height = await libav.AVFrame_height(pointer);
    const across = await libav.AVFrame_sample_aspect_ratio_num(pointer);
    const down = await libav.AVFrame_sample_aspect_ratio_den(pointer);
    for (const picture of pictures) await this.free(picture);
    // Not every codec names its rate; the times of the pictures tell it too.
    const counted = (pictures.length - 1) / (last.time - first.time);
    const rates = [await this.#decoder.namedRate(), counted];
    this.#rate =
      rates.find((rate) => rate >= SLOWEST_RATE && rate <= FASTEST_RATE) ??
      USUAL_RATE;
    const ofCodec = across > 0 && down > 0 ? ([across, down] as const) : null;
    return {
      width,
      height,
      pixel: pixelOfContainer(libav, this.#stream) ?? ofCodec ?? [1, 1],
      rate: this.#rate,
      startsAt: first.time,
    };
  }

  /** Decodes packets, and frees them; `end` also gives what is held back. */
  async decode(packets: readonly Pointer[], end: boolean): Promise<Picture[]> {
    const pictures: Picture[] = [];
    for (const pointer of await this.#decoder.decode(packets, end)) {
      const time = (await this.#decoder.timeOf(pointer)) ?? this.#next;
      this.#next = time + 1 / this.#rate;
      pictures.push({ pointer, time });
    }
    return pictures;
  }

  /** Frees a picture that nobody shows. */
  async free({ pointer }: Picture): Promise<void> {
    await this.#libav.av_frame_free_js(pointer);
  }

  /** Forgets what is held back, before packets from `time` on come. */
  async restart(time: number): Promise<void> {
    await this.#decoder.reset();
    this.#next = time;
  }
}
