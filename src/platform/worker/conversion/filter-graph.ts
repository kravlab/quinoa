// A graph of FFmpeg's filters, between a decoder and an encoder.
import type { FilterEnd, LibAv, Pointer, SoundData } from "./libav.ts";

/** Seconds added inside the filters, so that no timestamp is below zero there. */
export const FILTER_SHIFT = 10;

/** Writes `time`, in seconds, into a frame in units of 1/`rate` seconds. */
export async function stampFrame(
  libav: LibAv,
  frame: Pointer,
  time: number,
  rate: number,
): Promise<void> {
  const [low, high] = libav.f64toi64(Math.round((time + FILTER_SHIFT) * rate));
  await libav.AVFrame_pts_s(frame, low);
  await libav.AVFrame_ptshi_s(frame, high);
  await libav.AVFrame_time_base_s(frame, 1, rate);
}

/**
 * A graph that is built for the first frame and again whenever the frames change their
 * shape. Frames that go in belong to it.
 */
export class FilterGraph {
  readonly #libav: LibAv;
  readonly #frame: Pointer;
  #built: {
    readonly key: string;
    readonly graph: Pointer;
    readonly source: Pointer;
    readonly sink: Pointer;
  } | null = null;

  /** `frame` is one that the graph may use as its own. */
  constructor(libav: LibAv, frame: Pointer) {
    this.#libav = libav;
    this.#frame = frame;
  }

  /** Builds the graph, unless there is already one for frames like `input`. */
  async build(
    description: string,
    input: FilterEnd,
    output: FilterEnd,
  ): Promise<void> {
    await this.close();
    const [graph, source, sink] = await this.#libav.ff_init_filter_graph(
      description,
      input,
      output,
    );
    this.#built = { key: keyOf(input), graph, source, sink };
  }

  /** Whether the graph takes frames like `input`. */
  takes(input: FilterEnd): boolean {
    return this.#built?.key === keyOf(input);
  }

  /** Filters to frames inside WASM; without a `frame`, gives what is held back. */
  async toFrames(frame: Pointer | null): Promise<Pointer[]> {
    if (!this.#built) return [];
    const { source, sink } = this.#built;
    const [frames, fin] = frame === null ? [[], true] : [[frame], false];
    const options = { fin, copyoutFrame: "ptr" } as const;
    return this.#libav.ff_filter_multi(
      source,
      sink,
      this.#frame,
      frames,
      options,
    );
  }

  /** As `toFrames`, for sound that comes out of WASM. */
  async toSound(frame: Pointer | null): Promise<SoundData[]> {
    if (!this.#built) return [];
    const { source, sink } = this.#built;
    const [frames, fin] = frame === null ? [[], true] : [[frame], false];
    return this.#libav.ff_filter_multi(source, sink, this.#frame, frames, {
      fin,
    });
  }

  /** Frees the graph and what it holds back; the next frame needs a new one. */
  async close(): Promise<void> {
    const built = this.#built;
    this.#built = null;
    if (built) await this.#libav.avfilter_graph_free_js(built.graph);
  }
}

/** Tells the shapes of frames apart. */
const keyOf = (input: FilterEnd): string => Object.values(input).join();
