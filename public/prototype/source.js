// THROWAWAY PROTOTYPE. The input side: reads a file piece by piece, demuxes it,
// decodes picture and sound, and hands both through the filters.
import { PictureFilter, SoundFilter } from "./filters.js";

/** Bytes read from the file at a time. */
const READ_BYTES = 512 * 1024;

/** Bytes of packets demuxed in one step: two or three pictures of a DVD. */
const DEMUX_BYTES = 64 * 1024;

/** Pictures decoded when a file is opened, to count their rate. */
const RATE_FRAMES = 10;

const AV_FRAME_FLAG_INTERLACED = 8;
const AVDISCARD_ALL = 48;

/** Makes the device names of the inputs unique. */
let inputCount = 0;

/** One opened input file. */
export class Source {
  /**
   * @param libav the libav.js instance
   * @param blob the file
   * @param stages milliseconds spent by stage, added to here
   */
  constructor(libav, blob, stages) {
    this.libav = libav;
    this.blob = blob;
    this.stages = stages;
    this.interlacedFrames = 0;
    this.decodedFrames = 0;
  }

  /** Runs `work` and books its time under `stage`. */
  async #timed(stage, work) {
    const start = performance.now();
    const waited = this.stages.read;
    try {
      return await work();
    } finally {
      // The wait for the file is booked by itself, within demuxing.
      const reading = this.stages.read - waited;
      this.stages[stage] += performance.now() - start - reading;
    }
  }

  /** Opens the file and finds its streams; gives what the page shows of it. */
  async open() {
    const { libav, blob } = this;
    this.device = `input-${++inputCount}`;
    libav.onblockread = (name, position, length) =>
      this.#readBlock(name, position, length);
    await libav.mkblockreaderdev(this.device, blob.size);
    const [context, streams] = await libav.ff_init_demuxer_file(this.device);
    this.context = context;
    this.packet = await libav.av_packet_alloc();
    this.origin = (await this.#containerTime("start_time")) ?? 0;
    this.duration = (await this.#containerTime("duration")) ?? 0;

    for (const stream of streams) {
      const isVideo = stream.codec_type === libav.AVMEDIA_TYPE_VIDEO;
      const isAudio = stream.codec_type === libav.AVMEDIA_TYPE_AUDIO;
      if (isVideo && !this.video) {
        this.video = await this.#openDecoder(stream);
      } else if (isAudio && !this.audio) {
        this.audio = await this.#openDecoder(stream);
      } else {
        await libav.AVStream_discard_s(stream.ptr, AVDISCARD_ALL);
      }
    }
    if (!this.video) throw new Error("No picture that this build can decode");
    this.pictures = new PictureFilter(libav, this.video.frame);
    if (this.audio) this.sounds = new SoundFilter(libav, this.audio.frame);
    await this.#inspect();
    return {
      duration: this.duration,
      size: blob.size,
      width: this.width,
      height: this.height,
      aspect: this.aspect,
      fps: this.fps,
      interlaced: this.interlacedFrames > 0,
      video: this.video.name,
      audio: this.audio?.name,
      channels: this.audio?.channels,
    };
  }

  /** Answers libav.js with a piece of the file. */
  async #readBlock(name, position, length) {
    const { libav, blob } = this;
    const start = performance.now();
    try {
      const end = position + Math.max(length, READ_BYTES);
      const bytes = await blob.slice(position, end).arrayBuffer();
      this.stages.read += performance.now() - start;
      libav.ff_block_reader_dev_send(name, position, new Uint8Array(bytes));
    } catch (error) {
      libav.ff_block_reader_dev_send(name, position, null, { error });
    }
  }

  /** A time of the container in seconds; undefined when it gives none. */
  async #containerTime(name) {
    const { libav, context } = this;
    const value = libav.i64tof64(
      await libav[`AVFormatContext_${name}`](context),
      await libav[`AVFormatContext_${name}hi`](context),
    );
    return value === libav.AV_NOPTS_VALUE ? undefined : value / 1e6;
  }

  /** Opens the decoder of `stream`; undefined when the build has none. */
  async #openDecoder(stream) {
    const { libav } = this;
    const { codec_id, codecpar, index } = stream;
    if (!(await libav.avcodec_find_decoder(codec_id))) return undefined;
    const [, context, packet, frame] = await libav.ff_init_decoder(codec_id, {
      codecpar,
      // Without it libav.js leaves the frames with no unit of their stamps.
      time_base: [stream.time_base_num, stream.time_base_den],
    });
    const name = await libav.avcodec_get_name(codec_id);
    const channels =
      await libav.AVCodecParameters_ch_layout_nb_channels(codecpar);
    return { name, index, context, packet, frame, channels };
  }

  /** Decodes the first pictures, which tell more than the container does. */
  async #inspect() {
    const { libav, video } = this;
    const frames = [];
    for (let end = false; frames.length < RATE_FRAMES && !end;) {
      const step = await this.read();
      end = step.end;
      await this.freePackets(step.audio);
      frames.push(...(await this.decodeVideo(step.video, end)));
    }
    if (frames.length === 0) throw new Error("No picture could be decoded");
    const [{ pointer }] = frames;
    this.width = await libav.AVFrame_width(pointer);
    this.height = await libav.AVFrame_height(pointer);
    const aspect = [
      await libav.AVFrame_sample_aspect_ratio_num(pointer),
      await libav.AVFrame_sample_aspect_ratio_den(pointer),
    ];
    this.aspect = aspect[0] > 0 && aspect[1] > 0 ? aspect : [1, 1];
    await this.freeFrames(frames);
    const named =
      (await libav.AVCodecContext_framerate_num(video.context)) /
      (await libav.AVCodecContext_framerate_den(video.context));
    // Not every codec names its rate; the stamps of the pictures tell it too.
    const counted = (frames.length - 1) / (frames.at(-1).time - frames[0].time);
    const isRate = (fps) => fps >= 10 && fps <= 61;
    this.fps = [named, counted].find(isRate) ?? 25;
  }

  /** Moves to `time` or earlier, and forgets what decoders and filters hold. */
  async seek(time) {
    const { libav, context } = this;
    await this.#timed("demux", async () => {
      const target = libav.f64toi64(Math.round((time + this.origin) * 1e6));
      const backward = libav.AVSEEK_FLAG_BACKWARD;
      let result = await libav.av_seek_frame(context, -1, ...target, backward);
      if (result < 0) {
        result = await libav.av_seek_frame(context, -1, ...target, 0);
      }
      if (result < 0) {
        const reason = await libav.ff_error(result);
        throw new Error(`Seek to ${time} s failed: ${reason}`);
      }
    });
    await libav.avcodec_flush_buffers(this.video.context);
    if (this.audio) await libav.avcodec_flush_buffers(this.audio.context);
    this.lastVideoTime = undefined;
    await this.pictures.close();
    await this.sounds?.reset();
  }

  /** Demuxes the next packets of both streams, as pointers into WASM. */
  async read() {
    const { libav } = this;
    const [result, packets] = await this.#timed("demux", () =>
      libav.ff_read_frame_multi(this.context, this.packet, {
        limit: DEMUX_BYTES,
        copyoutPacket: "ptr",
      }),
    );
    const end = result === libav.AVERROR_EOF;
    if (result < 0 && !end && result !== -libav.EAGAIN) {
      throw new Error(`Reading failed: ${await libav.ff_error(result)}`);
    }
    return {
      end,
      video: packets[this.video.index] ?? [],
      audio: packets[this.audio?.index] ?? [],
    };
  }

  /** Frees packets that nobody decodes. */
  async freePackets(packets) {
    for (const packet of packets) await this.libav.av_packet_free_js(packet);
  }

  /** Frees pictures that nobody filters. */
  async freeFrames(frames) {
    for (const { pointer } of frames) {
      await this.libav.av_frame_free_js(pointer);
    }
  }

  /**
   * Decodes to frames that stay inside WASM. Errors are passed over: after a
   * seek the first packet of the sound may be the tail of a cut one.
   */
  #decode({ context, packet, frame }, packets, end) {
    return this.libav.ff_decode_multi(context, packet, frame, packets, {
      fin: end,
      ignoreErrors: true,
      copyoutFrame: "ptr",
    });
  }

  /** The decoded pictures, each with its `time` in seconds from the start. */
  async decodeVideo(packets, end) {
    const { libav } = this;
    const pointers = await this.#timed("decodeVideo", () =>
      this.#decode(this.video, packets, end),
    );
    const frames = [];
    for (const pointer of pointers) {
      const time =
        (await this.#timeOf(pointer)) ??
        (this.lastVideoTime ?? 0) + 1 / (this.fps ?? 25);
      this.lastVideoTime = time;
      const flags = await libav.AVFrame_flags(pointer);
      this.decodedFrames++;
      if (flags & AV_FRAME_FLAG_INTERLACED) this.interlacedFrames++;
      frames.push({ pointer, time });
    }
    return frames;
  }

  /** The time of the frame at `pointer`; undefined when it has none. */
  async #timeOf(pointer) {
    const { libav } = this;
    const stamp = libav.i64tof64(
      await libav.AVFrame_best_effort_timestamp(pointer),
      await libav.AVFrame_best_effort_timestamphi(pointer),
    );
    const number = await libav.AVFrame_time_base_num(pointer);
    const denominator = await libav.AVFrame_time_base_den(pointer);
    if (stamp === libav.AV_NOPTS_VALUE || !denominator) return undefined;
    return (stamp * number) / denominator - this.origin;
  }

  /** Deinterlaces and scales; `end` also asks for what the filter holds. */
  filterVideo(frames, size, end) {
    return this.#timed("deinterlace", async () => [
      ...(await this.pictures.add(frames, size)),
      ...(end ? await this.pictures.finish() : []),
    ]);
  }

  /** Decodes sound to stereo that starts at `from`; downmixing is included. */
  decodeAudio(packets, from, end) {
    const { libav, audio, sounds } = this;
    return this.#timed("decodeAudio", async () => {
      const out = [];
      for (const pointer of await this.#decode(audio, packets, end)) {
        const length =
          (await libav.AVFrame_nb_samples(pointer)) /
          (await libav.AVFrame_sample_rate(pointer));
        const time = (await this.#timeOf(pointer)) ?? sounds.next ?? from;
        if (time + length <= from) await libav.av_frame_free_js(pointer);
        else out.push(...(await sounds.add(pointer, time, from)));
      }
      if (end) out.push(...(await sounds.finish()));
      return out;
    });
  }

  /** Frees everything that the file holds. */
  async close() {
    const { libav } = this;
    await this.pictures?.close();
    await this.sounds?.close();
    for (const track of [this.video, this.audio]) {
      if (!track) continue;
      await libav.ff_free_decoder(track.context, track.packet, track.frame);
    }
    if (this.packet) await libav.av_packet_free_js(this.packet);
    if (this.context) await libav.avformat_close_input_js(this.context);
    await libav.unlink(this.device);
  }
}
