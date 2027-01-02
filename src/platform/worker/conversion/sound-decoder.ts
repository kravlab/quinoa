// Decodes the sound of a file to stereo without holes.
import { FILTER_SHIFT, FilterGraph, stampFrame } from "./filter-graph.ts";
import type { LibAv, Pointer, SoundData, Stream } from "./libav.ts";
import { StreamDecoder } from "./stream-decoder.ts";

/** What all sound is encoded from. */
export const SAMPLE_RATE = 48_000;
export const CHANNELS = 2;

/** FFmpeg's mask of the channels left and right. */
export const STEREO = 3;

/** FFmpeg's masks by the number of channels, for sound that names none. */
const USUAL_LAYOUTS = [0, 4, 3, 0xb, 0x107, 0x37, 0x3f, 0x70f, 0x63f];

/** Seconds of silence made at a time. */
const SILENCE_SECONDS = 1;

/** A piece of interleaved stereo. */
export interface Sound {
  readonly samples: Float32Array<ArrayBuffer>;
  /** Seconds from the start of the video. */
  readonly time: number;
}

/**
 * The sound of one Audio track, which starts exactly where it is asked to: silence
 * fills a gap, and what is earlier is cut off.
 */
export class SoundDecoder {
  readonly #libav: LibAv;
  readonly #decoder: StreamDecoder;
  readonly #graph: FilterGraph;
  readonly index: number;
  /** Seconds up to which sound was given out. */
  #reached = 0;
  /** What ends before it is of no use, however the timestamps of the file jitter. */
  #from = 0;

  /** `open` makes it, as opening the decoder takes time. */
  private constructor(libav: LibAv, decoder: StreamDecoder, index: number) {
    this.#libav = libav;
    this.#decoder = decoder;
    this.#graph = new FilterGraph(libav, decoder.frame);
    this.index = index;
  }

  /** Opens the decoder of `stream`; its times count from `origin`. */
  static async open(
    libav: LibAv,
    stream: Stream,
    origin: number,
  ): Promise<SoundDecoder> {
    const decoder = await StreamDecoder.open(libav, stream, origin);
    return new SoundDecoder(libav, decoder, stream.index);
  }

  /** Forgets what is held back; what comes next starts at `time`. */
  async restart(time: number): Promise<void> {
    await this.#decoder.reset();
    await this.#graph.close();
    this.#reached = time;
    this.#from = time;
  }

  /** Seconds at which `packet` is heard; null when the file does not tell. */
  timeOf(packet: Pointer): Promise<number | null> {
    return this.#decoder.timeOfPacket(packet);
  }

  /** Decodes packets, and frees them; `end` also gives what is held back. */
  async decode(packets: readonly Pointer[], end: boolean): Promise<Sound[]> {
    const libav = this.#libav;
    const sounds: Sound[] = [];
    for (const frame of await this.#decoder.decode(packets, end)) {
      const rate = await libav.AVFrame_sample_rate(frame);
      const length = (await libav.AVFrame_nb_samples(frame)) / rate;
      const time = (await this.#decoder.timeOf(frame)) ?? this.#reached;
      if (time + length <= this.#from) await libav.av_frame_free_js(frame);
      else sounds.push(...(await this.#filter(frame, time, rate)));
    }
    if (end) sounds.push(...this.#given(await this.#graph.toSound(null)));
    return sounds;
  }

  /** Turns one frame into stereo; mixing channels down is included. */
  async #filter(frame: Pointer, time: number, rate: number): Promise<Sound[]> {
    const libav = this.#libav;
    const channels = await libav.AVFrame_channels(frame);
    const input = {
      type: libav.AVMEDIA_TYPE_AUDIO,
      sample_rate: rate,
      // As text: libav.js takes the number 0, unsigned 8 bit, for none given.
      sample_fmt: String(await libav.AVFrame_format(frame)),
      channel_layout:
        (await libav.AVFrame_channel_layout(frame)) ||
        (USUAL_LAYOUTS[channels] ?? STEREO),
      time_base: [1, rate] as const,
    };
    if (!this.#graph.takes(input)) {
      // FFmpeg counts this one in samples of the input, not of the output.
      const first = Math.round((this.#reached + FILTER_SHIFT) * rate);
      await this.#graph.build(
        `aresample=${SAMPLE_RATE}:async=1:first_pts=${first}`,
        input,
        {
          type: libav.AVMEDIA_TYPE_AUDIO,
          sample_rate: SAMPLE_RATE,
          sample_fmt: libav.AV_SAMPLE_FMT_FLT,
          channel_layout: STEREO,
        },
      );
    }
    await stampFrame(libav, frame, time, rate);
    return this.#given(await this.#graph.toSound(frame));
  }

  /** Silence from where the sound has got to up to `time`. */
  async silenceTo(time: number): Promise<Sound[]> {
    const sounds: Sound[] = [];
    if (this.#reached >= time) return sounds;
    // The next frame starts a new graph, which cuts off what comes too late.
    await this.#graph.close();
    while (this.#reached < time) {
      const seconds = Math.min(SILENCE_SECONDS, time - this.#reached);
      const frames = Math.ceil(seconds * SAMPLE_RATE);
      const samples = new Float32Array(frames * CHANNELS);
      sounds.push({ samples, time: this.#reached });
      this.#reached += frames / SAMPLE_RATE;
    }
    this.#from = this.#reached;
    return sounds;
  }

  /** Gives each piece its time, and notes how far the sound has got. */
  #given(pieces: readonly SoundData[]): Sound[] {
    return pieces.map(({ data, pts, ptshi }) => {
      const time =
        this.#libav.i64tof64(pts, ptshi) / SAMPLE_RATE - FILTER_SHIFT;
      this.#reached = time + data.length / CHANNELS / SAMPLE_RATE;
      return { samples: data, time };
    });
  }
}
