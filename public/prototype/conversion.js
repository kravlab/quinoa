// THROWAWAY PROTOTYPE. The conversion of one stretch of a file, from `from` on.
import { SAMPLE_RATE, SD_COLOURS } from "./codecs.js";
import { TrackOutput } from "./track-output.js";

/** Frames that may wait in the encoders. */
const VIDEO_QUEUE = 6;
const AUDIO_QUEUE = 40;

/**
 * How far before the asked position reading starts, in seconds. MPEG files have
 * no index: a seek lands between key frames, so the next try goes further back.
 */
const FIRST_MARGIN = 1;
const MARGIN_GROWTH = 4;

/** Lets the messages to the Worker and the output of the encoders in. */
const channel = new MessageChannel();
const turn = () =>
  new Promise((resolve) => {
    channel.port1.onmessage = resolve;
    channel.port2.postMessage(0);
  });

/** Reads, decodes, filters, encodes and muxes until told to stop. */
export class Conversion {
  /**
   * @param message what the page asked for: `session`, `from`, `until`, `scale`
   * @param input `libav`, the `source`, its `info` and the `stages` to fill
   * @param output the chosen `size`, `aspect` and encoders
   * @param holdBack resolves when more may be converted
   */
  constructor(message, input, output, holdBack) {
    this.session = message.session;
    this.from = message.from;
    this.until = message.until ?? Infinity;
    Object.assign(this, input);
    this.size = { ...output.size, fps: input.info.fps };
    this.holdBack = holdBack;
    this.cancelled = false;
    this.margin = FIRST_MARGIN;
    this.located = false;
    this.pendingAudio = [];
    this.videoEnded = false;
    this.keyFrameAt = -Infinity;
    this.waited = 0;

    const outputOf = (kind, choice) =>
      new TrackOutput(
        this.libav,
        choice,
        { kind, aspect: output.aspect },
        (bytes, to) => this.#post({ type: "segment", kind, bytes, to }, bytes),
      );
    this.video = outputOf("video", output.video);
    this.audio = output.audio && outputOf("audio", output.audio);
  }

  #post(message, bytes) {
    const transfer = bytes ? [bytes.buffer] : [];
    postMessage({ session: this.session, ...message }, transfer);
  }

  /** Books the time of `work` under `stage`. */
  async #timed(stage, work) {
    const start = performance.now();
    await work();
    this.stages[stage] += performance.now() - start;
  }

  /** Converts up to the end, or until `cancelled` is set. */
  async run() {
    this.startedAt = performance.now();
    try {
      await this.#convert();
    } finally {
      await this.source.freePackets(this.pendingAudio);
      await this.video.close();
      await this.audio?.close();
    }
  }

  async #convert() {
    const { source } = this;
    await source.seek(Math.max(0, this.from - this.margin));
    for (let end = false; !end;) {
      const start = performance.now();
      await this.holdBack(this);
      this.waited += performance.now() - start;
      if (this.cancelled) return;

      const step = await source.read();
      const done = step.end || this.videoEnded;
      const frames = await source.decodeVideo(step.video, step.end);
      if (this.audio) this.pendingAudio.push(...step.audio);
      if (!this.located && (await this.#missed(frames))) continue;
      await this.#convertVideo(frames, step.end);
      if (this.audio && (this.located || step.end)) {
        await this.#convertAudio(step.end);
      }
      if (done) await this.#timed("encode", () => this.#flush());
      await this.#timed("mux", async () => {
        await this.video.mux({ last: done });
        await this.audio?.mux({ last: done });
      });
      end = done;
      this.#report(end);
      await turn();
    }
  }

  /**
   * Whether the first picture after the seek is already past the asked
   * position; if so, this seeks once more, further back.
   */
  async #missed(frames) {
    if (frames.length === 0) return false;
    const atStart = this.margin >= this.from;
    if (atStart || frames[0].time <= this.from) {
      this.located = true;
      return false;
    }
    await this.source.freeFrames(frames);
    await this.source.freePackets(this.pendingAudio.splice(0));
    this.margin *= MARGIN_GROWTH;
    await this.source.seek(Math.max(0, this.from - this.margin));
    return true;
  }

  async #convertVideo(frames, end) {
    const { source, from } = this;
    const length = 1 / this.info.fps;
    // Deinterlacing looks at the picture before, so that one is kept as well.
    const wanted = frames.filter(({ time }) => time + 2 * length >= from);
    await source.freeFrames(frames.filter((frame) => !wanted.includes(frame)));
    for (const frame of await source.filterVideo(wanted, this.size, end)) {
      const past = frame.time >= this.until;
      if (past) this.videoEnded = true;
      if (past || frame.time + length <= from + 1e-4) {
        await source.freeFrames([frame]);
        continue;
      }
      await this.#timed("encode", () => this.#encodePicture(frame, length));
    }
  }

  async #encodePicture({ pointer, time }, length) {
    // The first picture reaches back to the asked position, if it is later.
    const isFirst = this.keyFrameAt === -Infinity;
    const at = isFirst ? Math.min(time, this.from) : time;
    const keyFrame = at - this.keyFrameAt >= 1;
    if (keyFrame) this.keyFrameAt = at;
    await this.video.room(VIDEO_QUEUE);
    const picture = await this.#pictureAt(pointer, at, length);
    await this.libav.av_frame_free_js(pointer);
    this.video.encode(picture, { keyFrame });
  }

  /** The picture for the encoder, read straight from the memory of WASM. */
  async #pictureAt(pointer, time, length) {
    const { libav, size } = this;
    const planes = [];
    for (let plane = 0; plane < 3; plane++) {
      planes.push({
        offset: await libav.AVFrame_data_a(pointer, plane),
        stride: await libav.AVFrame_linesize_a(pointer, plane),
        rows: plane === 0 ? size.height : size.height / 2,
      });
    }
    const start = Math.min(...planes.map(({ offset }) => offset));
    const end = Math.max(
      ...planes.map(({ offset, stride, rows }) => offset + stride * rows),
    );
    return new VideoFrame(libav.HEAPU8.subarray(start, end), {
      format: "I420",
      codedWidth: size.width,
      codedHeight: size.height,
      layout: planes.map(({ offset, stride }) => ({
        offset: offset - start,
        stride,
      })),
      timestamp: Math.round(time * 1e6),
      duration: Math.round(length * 1e6),
      colorSpace: SD_COLOURS,
    });
  }

  async #convertAudio(end) {
    const packets = this.pendingAudio.splice(0);
    const sounds = await this.source.decodeAudio(packets, this.from, end);
    await this.#timed("encode", async () => {
      for (const { data, time } of sounds) {
        if (time >= this.until) continue;
        await this.audio.room(AUDIO_QUEUE);
        const sound = new AudioData({
          format: "f32",
          sampleRate: SAMPLE_RATE,
          numberOfChannels: 2,
          numberOfFrames: data.length / 2,
          timestamp: Math.round(time * 1e6),
          data,
        });
        this.audio.encode(sound);
      }
    });
  }

  async #flush() {
    await this.video.flush();
    await this.audio?.flush();
  }

  #report(done) {
    const { source, from } = this;
    this.#post({
      type: done ? "done" : "progress",
      converted: (this.video.writtenTo ?? from) - from,
      busy: performance.now() - this.startedAt - this.waited,
      stages: { ...this.stages },
      interlaced: source.interlacedFrames / source.decodedFrames,
    });
  }
}
