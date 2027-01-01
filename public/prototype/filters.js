// THROWAWAY PROTOTYPE. FFmpeg's filters between the decoders and the encoders.
import { SAMPLE_RATE } from "./codecs.js";
import { AV_FRAME_FLAG_DISCARD } from "./pictures.js";

/** Seconds added inside the filters, so that no stamp is below zero there. */
const SHIFT = 10;

const STEREO = 3;

/** FFmpeg's channel layouts by channel count, for sound that names none. */
const DEFAULT_LAYOUTS = [0, 4, 3, 0xb, 0x107, 0x37, 0x3f, 0x70f, 0x63f];

/** Stamps the frame at `pointer` with `time`, in units of 1/`rate` seconds. */
async function stamp(libav, pointer, time, rate) {
  const [low, high] = libav.f64toi64(Math.round((time + SHIFT) * rate));
  await libav.AVFrame_pts_s(pointer, low);
  await libav.AVFrame_ptshi_s(pointer, high);
  await libav.AVFrame_time_base_s(pointer, 1, rate);
}

/**
 * A filter graph that is built for the first frame and again whenever the
 * frames change their shape.
 */
class Graph {
  /** @param frame an AVFrame that the filter may use as its own */
  constructor(libav, frame) {
    this.libav = libav;
    this.frame = frame;
  }

  /** Builds the graph, unless it is already there for the same `input`. */
  async open(describe, input, output) {
    const key = Object.values(input).join();
    if (this.key === key) return;
    await this.close();
    const [graph, source, sink] = await this.libav.ff_init_filter_graph(
      describe(),
      input,
      output,
    );
    Object.assign(this, { key, graph, source, sink });
  }

  /** Runs the frames at `pointers` through the graph. */
  run(pointers, options) {
    return this.libav.ff_filter_multi(
      this.source,
      this.sink,
      this.frame,
      pointers,
      options,
    );
  }

  /** Frees the graph; the next frame builds a new one. */
  async close() {
    if (this.graph) await this.libav.avfilter_graph_free_js(this.graph);
    this.graph = undefined;
    this.key = undefined;
  }
}

/**
 * Deinterlaces the pictures that are interlaced and scales all to one size, in
 * YUV 4:2:0. Frames are pointers into WASM, each with its time in seconds.
 */
export class PictureFilter extends Graph {
  /** Takes `frames` in. A picture comes out when the next one is in. */
  async add(frames, { width, height, fps }) {
    const { libav } = this;
    const out = [];
    for (const { pointer, time } of frames) {
      const input = {
        type: libav.AVMEDIA_TYPE_VIDEO,
        width: await libav.AVFrame_width(pointer),
        height: await libav.AVFrame_height(pointer),
        pix_fmt: await libav.AVFrame_format(pointer),
        time_base: [1, 1e6],
        frame_rate: Math.round(fps),
      };
      const describe = () => {
        const deinterlace = "yadif=mode=send_frame:deint=interlaced";
        if (input.width === width && input.height === height) {
          return deinterlace;
        }
        // Deinterlacing costs the most, so the width shrinks before it. The
        // height may not: that would mix the two fields.
        const fast = "flags=fast_bilinear";
        return `scale=${width}:${input.height}:${fast},${deinterlace},scale=${width}:${height}:${fast}`;
      };
      const pix_fmt = libav.AV_PIX_FMT_YUV420P;
      const type = libav.AVMEDIA_TYPE_VIDEO;
      await this.open(describe, input, { type, width, height, pix_fmt });
      await stamp(libav, pointer, time, 1e6);
      out.push(...(await this.#take([pointer], false)));
    }
    return out;
  }

  /** The pictures that the filter still holds at the end. */
  async finish() {
    return this.graph ? this.#take([], true) : [];
  }

  async #take(pointers, fin) {
    const { libav } = this;
    const out = [];
    for (const pointer of await this.run(pointers, {
      fin,
      copyoutFrame: "ptr",
    })) {
      // A picture that another filter Worker gives; its neighbour needed it here.
      if ((await libav.AVFrame_flags(pointer)) & AV_FRAME_FLAG_DISCARD) {
        await libav.av_frame_free_js(pointer);
        continue;
      }
      const pts = libav.i64tof64(
        await libav.AVFrame_pts(pointer),
        await libav.AVFrame_ptshi(pointer),
      );
      const number = await libav.AVFrame_time_base_num(pointer);
      const denominator = await libav.AVFrame_time_base_den(pointer);
      out.push({ pointer, time: (pts * number) / denominator - SHIFT });
    }
    return out;
  }
}

/**
 * Turns sound into interleaved stereo floats that start at `from` exactly:
 * silence fills a gap, and what is earlier is cut off.
 */
export class SoundFilter extends Graph {
  /** Takes in the frame at `pointer`, which starts at `time`. */
  async add(pointer, time, from) {
    const { libav } = this;
    const rate = await libav.AVFrame_sample_rate(pointer);
    const input = {
      type: libav.AVMEDIA_TYPE_AUDIO,
      sample_rate: rate,
      sample_fmt: await libav.AVFrame_format(pointer),
      channel_layout:
        (await libav.AVFrame_channel_layout(pointer)) ||
        DEFAULT_LAYOUTS[await libav.AVFrame_channels(pointer)],
      time_base: [1, rate],
    };
    const describe = () => {
      // FFmpeg counts this one in samples of the input, not of the output.
      const first = Math.round(((this.next ?? from) + SHIFT) * rate);
      return `aresample=${SAMPLE_RATE}:async=1:first_pts=${first}`;
    };
    await this.open(describe, input, {
      type: libav.AVMEDIA_TYPE_AUDIO,
      sample_rate: SAMPLE_RATE,
      sample_fmt: libav.AV_SAMPLE_FMT_FLT,
      channel_layout: STEREO,
    });
    await stamp(libav, pointer, time, rate);
    return this.#take([pointer], false);
  }

  /** The sound that the filter still holds at the end. */
  async finish() {
    return this.graph ? this.#take([], true) : [];
  }

  /** Forgets where the sound stood, for a start at another position. */
  async reset() {
    await this.close();
    this.next = undefined;
  }

  async #take(pointers, fin) {
    const frames = await this.run(pointers, { fin });
    return frames.map(({ data, pts, ptshi }) => {
      const time = this.libav.i64tof64(pts, ptshi) / SAMPLE_RATE - SHIFT;
      this.next = time + data.length / 2 / SAMPLE_RATE;
      return { data, time };
    });
  }
}
