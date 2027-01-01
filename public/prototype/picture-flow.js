// THROWAWAY PROTOTYPE. The way of the pictures of one conversion from the decoder
// to the encoder: through the filter Workers, or as one field with no filter.
import { AV_FRAME_FLAG_INTERLACED, videoFrameOf } from "./pictures.js";

/** Takes decoded frames in, and gives VideoFrames out in the same order. */
export class PictureFlow {
  /**
   * @param input `libav`, the `team` of filter Workers, how many of them are to
   *   work (`filterWorkers`), and the `stages`
   * @param size `width`, `height` and `fps` of what goes out
   * @param oneField whether `size` is that of one field of the pictures
   */
  constructor({ libav, team, filterWorkers, stages }, size, oneField) {
    Object.assign(this, { libav, team, filterWorkers, stages, size });
    this.fields = [];
    /**
     * Ends with the first picture that is no such field. All later ones then go
     * through the filter too: a field would overtake those under way there.
     */
    this.takesFields = oneField;
    this.isFiltered = false;
  }

  /** Takes in the frame at `pointer`, and frees it. */
  async add({ pointer, time }) {
    this.takesFields &&= await this.#isInterlaced(pointer);
    if (this.takesFields) {
      const start = performance.now();
      const { libav, size } = this;
      const frame = await videoFrameOf(libav, pointer, size, time, true);
      this.fields.push({ frame, time });
      this.stages.copy += performance.now() - start;
    } else {
      if (!this.isFiltered) this.team.start(this.size, this.filterWorkers);
      this.isFiltered = true;
      await this.team.add(this.libav, pointer, time);
    }
    await this.libav.av_frame_free_js(pointer);
  }

  /** Whether one field of the frame can be read as a picture of `size`. */
  async #isInterlaced(pointer) {
    const { libav, size } = this;
    const flags = await libav.AVFrame_flags(pointer);
    const width = await libav.AVFrame_width(pointer);
    const height = await libav.AVFrame_height(pointer);
    return (
      (flags & AV_FRAME_FLAG_INTERLACED) !== 0 &&
      (await libav.AVFrame_format(pointer)) === libav.AV_PIX_FMT_YUV420P &&
      fieldSize(width, height).width === size.width &&
      fieldSize(width, height).height === size.height
    );
  }

  /** Waits for everything that is still in the filter. */
  async finish() {
    if (this.isFiltered) await this.team.finish();
  }

  /** The pictures that are done, as `frame` and `time`. */
  take() {
    const filtered = this.isFiltered ? this.team.take() : [];
    return [...this.fields.splice(0), ...filtered];
  }

  /** Drops what is under way. */
  close() {
    for (const { frame } of this.fields.splice(0)) frame.close();
    if (this.isFiltered) this.team.drop();
  }
}

/** The size of one field: even for 4:2:0, and never beyond the picture. */
export function fieldSize(width, height) {
  return { width: width - (width % 2), height: 2 * Math.floor(height / 4) };
}
