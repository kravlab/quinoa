// Deinterlaces pictures, and brings them to one size in YUV 4:2:0.
import { FILTER_SHIFT, FilterGraph, stampFrame } from "./filter-graph.ts";
import type { LibAv, Pointer } from "./libav.ts";
import { FLAG_DISCARD, type OutputShape } from "./picture-copies.ts";
import type { Picture } from "./picture-decoder.ts";

/** Units of the timestamps in the filter, by the second. */
const UNITS = 1e6;

/** Only interlaced pictures are changed, each to one. */
const DEINTERLACE = "yadif=mode=send_frame:deint=interlaced";

/** The filter of one run of pictures after another. */
export class PictureFilter {
  readonly #libav: LibAv;
  readonly #graph: FilterGraph;

  /** `frame` is one that the filter may use as its own. */
  constructor(libav: LibAv, frame: Pointer) {
    this.#libav = libav;
    this.#graph = new FilterGraph(libav, frame);
  }

  /** Takes a picture in, and frees it. It comes out when the next one is in. */
  async add(
    { pointer, time }: Picture,
    shape: OutputShape,
  ): Promise<Picture[]> {
    const libav = this.#libav;
    const { width, height } = shape;
    const input = {
      type: libav.AVMEDIA_TYPE_VIDEO,
      width: await libav.AVFrame_width(pointer),
      height: await libav.AVFrame_height(pointer),
      pix_fmt: await libav.AVFrame_format(pointer),
      time_base: [1, UNITS] as const,
      frame_rate: Math.round(shape.rate),
    };
    if (!this.#graph.takes(input)) {
      const isSize = input.width === width && input.height === height;
      const scale = isSize ? "" : `,scale=${width}:${height}`;
      await this.#graph.build(DEINTERLACE + scale, input, {
        type: libav.AVMEDIA_TYPE_VIDEO,
        width,
        height,
        pix_fmt: libav.AV_PIX_FMT_YUV420P,
      });
    }
    await stampFrame(libav, pointer, time, UNITS);
    return this.#shown(await this.#graph.toFrames(pointer));
  }

  /** The pictures that the filter still holds. */
  async finish(): Promise<Picture[]> {
    return this.#shown(await this.#graph.toFrames(null));
  }

  /** Forgets everything, for pictures of another place. */
  close(): Promise<void> {
    return this.#graph.close();
  }

  /** The pictures that are to go out, each with its time. */
  async #shown(pointers: readonly Pointer[]): Promise<Picture[]> {
    const libav = this.#libav;
    const pictures: Picture[] = [];
    for (const pointer of pointers) {
      // Another filter Worker gives this one; its neighbour needed it here.
      if ((await libav.AVFrame_flags(pointer)) & FLAG_DISCARD) {
        await libav.av_frame_free_js(pointer);
        continue;
      }
      const stamp = libav.i64tof64(
        await libav.AVFrame_pts(pointer),
        await libav.AVFrame_ptshi(pointer),
      );
      const numerator = await libav.AVFrame_time_base_num(pointer);
      const denominator = await libav.AVFrame_time_base_den(pointer);
      const time = (stamp * numerator) / denominator - FILTER_SHIFT;
      pictures.push({ pointer, time });
    }
    return pictures;
  }
}
