// The conversion Worker's side of deinterlacing: shares the pictures among two filter
// Workers, and gives the results in order. The second one made the conversion 1.7
// times faster on a phone (docs/research/video-conversion-on-a-phone.md).
import { FilterLink, type Sent } from "./filter-link.ts";
import type { FilteredPicture } from "./filter-messages.ts";
import type { LibAv } from "./libav.ts";
import { copyOut, FLAG_DISCARD, type OutputShape } from "./picture-copies.ts";
import type { Picture } from "./picture-decoder.ts";

/**
 * Consecutive pictures that one of the filter Workers gets before it is the other
 * one's turn. Deinterlacing looks at the picture before and the one after, so the two
 * pictures at every border go to both Workers.
 */
const GROUP = 4;

/**
 * Messages that may wait or be under work in each filter Worker. They keep it busy
 * while the conversion Worker demuxes, decodes a few pictures at a time, and hands a
 * group to the other one.
 */
const MOST_UNDER_WAY = 8;

/** The filter Workers, which serve one run of pictures after another. */
export class FilterTeam {
  readonly #links: readonly [FilterLink, FilterLink];
  #run = 0;
  #shape: OutputShape | null = null;
  /** How many pictures the run has got. */
  #added = 0;
  /** The messages of the run in the order of the pictures they give. */
  readonly #sent: Sent[] = [];
  /** Buffers that came back, for the next pictures. */
  readonly #buffers: ArrayBuffer[] = [];
  /** Why no picture comes any more. */
  #failure: Error | null = null;
  /** Has whoever waits look again. */
  #wake: () => void = () => {};

  /** Starts both Workers, which load the library meanwhile. */
  constructor() {
    /** Starts one Worker. */
    const link = () =>
      new FilterLink(
        (sent, buffer) => this.#answered(sent, buffer),
        (error) => {
          this.#failure ??= error;
          this.#wake();
        },
      );
    this.#links = [link(), link()];
  }

  /** Starts a run that gives pictures of `shape`, and ends the run before. */
  start(shape: OutputShape): void {
    this.drop();
    this.#shape = shape;
    this.#added = 0;
    for (const link of this.#links) {
      link.send({ type: "start", run: this.#run, shape });
    }
  }

  /** Ends the run: what is still under way comes to nothing. */
  drop(): void {
    this.#run += 1;
    this.#shape = null;
    for (const { pictures } of this.#sent.splice(0)) closeAll(pictures);
  }

  /**
   * Hands over copies of `picture`, which the caller still frees. Waits only while
   * too many are under way; the result comes later, through `take`.
   */
  async add(libav: LibAv, picture: Picture): Promise<void> {
    if (!this.#shape) throw new Error("No run of the filters was started.");
    const index = this.#added;
    this.#added += 1;
    const isOdd = Math.floor(index / GROUP) % 2 === 1;
    const [own, other] = isOdd ? [1, 0] : [0, 1];
    // It completes the last picture of the other Worker, which comes first.
    if (index > 0 && index % GROUP === 0) {
      await this.#hand(this.#links[other]!, libav, picture, true);
    }
    await this.#hand(this.#links[own]!, libav, picture, false);
    // It is the picture before the next group.
    if (index % GROUP === GROUP - 1) {
      await this.#hand(this.#links[other]!, libav, picture, true);
    }
  }

  /** Waits until all pictures of the run are back. */
  async finish(): Promise<void> {
    for (const link of this.#links) {
      this.#sent.push(link.send({ type: "finish", run: this.#run }));
    }
    await this.#until(() => this.#sent.every(({ pictures }) => pictures));
  }

  /** The next pictures, up to the first one that is still under way. */
  take(): FilteredPicture[] {
    this.#throwFailure();
    const waiting = this.#sent.findIndex(({ pictures }) => !pictures);
    const count = waiting < 0 ? this.#sent.length : waiting;
    const answered = this.#sent.splice(0, count);
    return answered.flatMap(({ pictures }) => pictures ?? []);
  }

  /**
   * Sends one copy of a picture through `link`. An overlap is only looked at: the
   * filter does no work for it, and its result is dropped.
   */
  async #hand(
    link: FilterLink,
    libav: LibAv,
    { pointer, time }: Picture,
    isOverlap: boolean,
  ): Promise<void> {
    await this.#until(() => link.waiting < MOST_UNDER_WAY);
    const copy = await copyOut(libav, pointer, (size) => this.#buffer(size));
    // Without the flag for interlaced ones the filter hands a picture on as it is.
    const picture = isOverlap ? { ...copy, flags: FLAG_DISCARD } : copy;
    this.#sent.push(
      link.send({ type: "picture", run: this.#run, time, picture }),
    );
  }

  /** A buffer of at least `size` bytes; those that are too small leave. */
  #buffer(size: number): ArrayBuffer {
    for (;;) {
      const buffer = this.#buffers.pop();
      if (!buffer) return new ArrayBuffer(size);
      if (buffer.byteLength >= size) return buffer;
    }
  }

  /** Throws when one of the filter Workers has failed. */
  #throwFailure(): void {
    if (this.#failure) throw this.#failure;
  }

  /** Waits for answers until `isMet`. */
  async #until(isMet: () => boolean): Promise<void> {
    this.#throwFailure();
    while (!isMet()) {
      await new Promise<void>((resolve) => {
        this.#wake = resolve;
      });
      this.#throwFailure();
    }
  }

  /** Takes in the answer to a message. */
  #answered(sent: Sent, buffer: ArrayBuffer | null): void {
    if (buffer) this.#buffers.push(buffer);
    if (sent.run !== this.#run) closeAll(sent.pictures);
    this.#wake();
  }
}

/** Frees pictures that nobody encodes. */
function closeAll(pictures: readonly FilteredPicture[] | null): void {
  for (const { frame } of pictures ?? []) frame.close();
}
