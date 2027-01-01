// THROWAWAY PROTOTYPE. The first Worker's side of deinterlacing: shares the
// pictures among one or two filter Workers, and gives the results in order.
import { FilterLink } from "./filter-link.js";
import { AV_FRAME_FLAG_DISCARD, copyOut } from "./pictures.js";

/**
 * Consecutive pictures that one of two filter Workers gets before it is the
 * other one's turn. Deinterlacing looks at the picture before and the one after,
 * so the two pictures at every border go to both Workers.
 */
const GROUP = 4;

/**
 * Messages that may wait or be under work in each filter Worker. They keep it
 * busy while the first Worker demuxes, decodes a few pictures at a time, and
 * hands a group to the other one.
 */
const MOST_UNDER_WAY = 8;

/** The filter Workers, which serve one run after another. */
export class FilterTeam {
  /**
   * Starts both filter Workers, so that either number of them is ready.
   * @param stages milliseconds by stage, added to here: `copy` and `wait` of
   *   this Worker, `filter1` and `filter2` of the filter Workers
   */
  constructor(stages) {
    this.stages = stages;
    this.run = 0;
    /** Buffers that came back, for the next pictures. */
    this.pool = [];
    /** The messages of the run in the order of the pictures they give. */
    this.sent = [];
    this.wake = () => {};
    this.links = ["filter1", "filter2"].map(
      (stage) => new FilterLink((message) => this.#answered(message, stage)),
    );
    this.active = [];
  }

  /**
   * Starts a run that gives pictures of `size` with `count` filter Workers, one
   * or two, and ends the run before.
   */
  start(size, count) {
    this.drop();
    this.added = 0;
    this.active = this.links.slice(0, count);
    for (const link of this.active) link.start({ run: this.run, size });
  }

  /** Ends the run: what is still under way comes to nothing. */
  drop() {
    this.run++;
    for (const { pictures } of this.sent.splice(0)) {
      for (const { frame } of pictures ?? []) frame.close();
    }
  }

  /**
   * Hands over copies of the frame at `pointer`. Waits only while too many are
   * under way; the result comes later, through `take`.
   */
  async add(libav, pointer, time) {
    const index = this.added++;
    const turn = Math.floor(index / GROUP) % this.active.length;
    const hand = (link, isOverlap) =>
      this.#hand(link, { libav, pointer, time, isOverlap });
    const other = this.active[1 - turn];
    // It completes the last picture of the other Worker, which comes first.
    if (other && index > 0 && index % GROUP === 0) await hand(other, true);
    await hand(this.active[turn], false);
    // It is the picture before the next group.
    if (other && index % GROUP === GROUP - 1) await hand(other, true);
  }

  /** Waits until all pictures of the run are back. */
  async finish() {
    for (const link of this.active) {
      this.sent.push(link.send({ type: "finish", run: this.run }));
    }
    await this.#until(() => this.sent.every(({ pictures }) => pictures));
  }

  /**
   * The next pictures, as `frame` and `time`, up to the first one that is still
   * under way.
   */
  take() {
    this.#check();
    const waiting = this.sent.findIndex(({ pictures }) => !pictures);
    const answered = this.sent.splice(0, waiting < 0 ? Infinity : waiting);
    return answered.flatMap(({ pictures }) => pictures);
  }

  /**
   * Sends one copy of a frame through `link`. An overlap is only looked at: the
   * filter does no work for it, and its result is dropped.
   */
  async #hand(link, { libav, pointer, time, isOverlap }) {
    await this.#until(() => link.sent.length < MOST_UNDER_WAY);
    const start = performance.now();
    const picture = await copyOut(libav, pointer, (size) => this.#buffer(size));
    // Without the flag for interlaced ones the filter hands a picture on as it is.
    if (isOverlap) picture.flags = AV_FRAME_FLAG_DISCARD;
    const message = { type: "picture", run: this.run, time, picture };
    this.sent.push(link.send(message, [picture.buffer]));
    this.stages.copy += performance.now() - start;
  }

  /** A buffer of at least `size` bytes; those that are too small leave. */
  #buffer(size) {
    while (this.pool.length > 0) {
      const buffer = this.pool.pop();
      if (buffer.byteLength >= size) return buffer;
    }
    return new ArrayBuffer(size);
  }

  /** Throws when one of the filter Workers at work has failed. */
  #check() {
    const failed = this.active.find(({ error }) => error);
    if (failed) throw failed.error;
  }

  /** Waits for answers until `isMet`, and books the time. */
  async #until(isMet) {
    const start = performance.now();
    this.#check();
    while (!isMet()) {
      await new Promise((resolve) => {
        this.wake = resolve;
      });
      this.#check();
    }
    this.stages.wait += performance.now() - start;
  }

  /** Takes in the answer to a message, or the failure of its link. */
  #answered(answer, stage) {
    if (answer?.buffer) this.pool.push(answer.buffer);
    if (answer?.run === this.run) {
      this.stages[stage] += answer.busy;
    } else {
      for (const { frame } of answer?.pictures ?? []) frame.close();
    }
    this.wake();
  }
}
