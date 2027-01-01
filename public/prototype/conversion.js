// THROWAWAY PROTOTYPE. The conversion of one stretch of a file, from `from` on.
import { SAMPLE_RATE } from "./codecs.js";
import { PictureFlow } from "./picture-flow.js";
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
   * @param input `libav`, the `source`, its `info`, the `team` of filter Workers,
   *   how many of them are to work (`filterWorkers`), and the `stages` to fill
   * @param output the chosen `size`, whether that is `oneField`, the `aspect` and
   *   the encoders
   * @param holdBack resolves when more may be converted
   */
  constructor(message, input, output, holdBack) {
    this.session = message.session;
    this.from = message.from;
    this.until = message.until ?? Infinity;
    Object.assign(this, input);
    const size = { ...output.size, fps: input.info.fps };
    this.pictures = new PictureFlow(input, size, output.oneField);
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
      this.pictures.close();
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

  /**
   * Hands the decoded `frames` on, and encodes the pictures that are done by
   * now: with filter Workers at work, those are earlier ones.
   */
  async #convertVideo(frames, end) {
    const { source, pictures, from } = this;
    const length = 1 / this.info.fps;
    for (const frame of frames) {
      // Deinterlacing looks at the picture before, so that one is kept as well.
      if (frame.time + 2 * length >= from) await pictures.add(frame);
      else await source.freeFrames([frame]);
    }
    if (end) await pictures.finish();
    const finished = pictures.take();
    try {
      for (const { frame, time } of finished) {
        if (time >= this.until) this.videoEnded = true;
        else if (time + length > from + 1e-4) {
          await this.#timed("encode", () => this.#encodePicture(frame, time));
        }
      }
    } finally {
      // The encoder closed those that it got; once more does no harm.
      for (const { frame } of finished) frame.close();
    }
  }

  async #encodePicture(frame, time) {
    // The first picture reaches back to the asked position, if it is later.
    const isFirst = this.keyFrameAt === -Infinity;
    const at = isFirst ? Math.min(time, this.from) : time;
    const keyFrame = at - this.keyFrameAt >= 1;
    if (keyFrame) this.keyFrameAt = at;
    await this.video.room(VIDEO_QUEUE);
    const timestamp = Math.round(at * 1e6);
    const { duration } = frame;
    const picture =
      at === time ? frame : new VideoFrame(frame, { timestamp, duration });
    this.video.encode(picture, { keyFrame });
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
      reads: { ...source.reader.reads },
      interlaced: source.interlacedFrames / source.decodedFrames,
    });
  }
}
