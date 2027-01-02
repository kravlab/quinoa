// The conversion of one file from one position on, a little ahead of playback (D6).
import type { TrackKind } from "./conversion-messages.ts";
import type { FilterTeam } from "./filter-team.ts";
import type { OnFragment } from "./fragment-writer.ts";
import type { LibAv, Pointer } from "./libav.ts";
import type { OpenedSource } from "./opened-source.ts";
import type { PathStart, TrackPath } from "./track-path.ts";

/** Seconds converted ahead of the position. */
const AHEAD_SECONDS = 30;

/**
 * Seconds before the asked position at which reading starts. Some files have no index:
 * a seek lands between keyframes, so the next try goes further back by this factor.
 */
const FIRST_MARGIN = 1;
const MARGIN_GROWTH = 4;

/**
 * With a margin of so many seconds no keyframe is waited for. Some files have only the
 * first one: each of their pictures brings a part of the next whole one.
 */
const NO_KEYFRAMES = 64;

/** Two times that are less than this apart are the same one. */
const SAME_SECONDS = 1e-3;

/** Lets the messages to the Worker and the output of the encoders in. */
const channel = new MessageChannel();
const turn = () =>
  new Promise<void>((resolve) => {
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(0);
  });

/** Gets the next fragment of a track. */
export type OnTrackFragment = (
  kind: TrackKind,
  ...fragment: Parameters<OnFragment>
) => void;

/** One run from the position asked for to the end of the file. */
export class Conversion {
  readonly #libav: LibAv;
  readonly #source: OpenedSource;
  readonly #from: number;
  readonly #picture: TrackPath;
  readonly #sound: TrackPath | null;
  #margin = FIRST_MARGIN;
  /** The file is read from its first byte on. */
  #isRewound = false;
  /** All of the file is read, though some of its sound may still wait. */
  #hasEnded = false;
  /** Where playback stands. */
  #position: number;
  #isCancelled = false;
  /**
   * Since the last step began, playback has moved, an encoder has given something, or
   * the run was cancelled.
   */
  #hasNews = false;
  /** Ends the waiting for news. */
  #wake: () => void = () => {};

  /** Starts nothing before `run`. */
  constructor(parts: {
    libav: LibAv;
    source: OpenedSource;
    team: FilterTeam;
    from: number;
    onFragment: OnTrackFragment;
  }) {
    const { libav, source, team, from, onFragment } = parts;
    this.#libav = libav;
    this.#source = source;
    this.#from = from;
    this.#position = from;
    /** What a path of a track of `kind` is started with. */
    const startOf = (kind: TrackKind): PathStart => ({
      ...{ libav, team, from },
      onFragment: (...fragment) => onFragment(kind, ...fragment),
      onEncoded: () => this.#tellNews(),
    });
    this.#picture = source.picture.start(startOf("video"));
    this.#sound = source.sound?.start(startOf("audio")) ?? null;
  }

  /** Tells where playback stands, which may let the run go on. */
  moveTo(position: number): void {
    this.#position = position;
    this.#tellNews();
  }

  /** Ends the run at its next step. */
  cancel(): void {
    this.#isCancelled = true;
    this.#tellNews();
  }

  /** Converts up to the end; resolves with whether it got there uncancelled. */
  async run(): Promise<boolean> {
    try {
      await this.#enter();
      while (!this.#isCancelled) {
        this.#hasNews = false;
        const limit = this.#position + AHEAD_SECONDS;
        const isNeeded = this.#picture.reached <= limit;
        if (await this.#step(isNeeded, limit)) return true;
        await (isNeeded ? turn() : this.#untilNews());
      }
      return false;
    } finally {
      for (const path of this.#paths) await path.close();
    }
  }

  /** The tracks that are converted. */
  get #paths(): TrackPath[] {
    return this.#sound ? [this.#picture, this.#sound] : [this.#picture];
  }

  /** Has the file read from the margin before the position on. */
  async #enter(): Promise<void> {
    await this.#source.input.seek(Math.max(0, this.#from - this.#margin));
    const takesAny = this.#margin >= NO_KEYFRAMES;
    for (const path of this.#paths) await path.restart(takesAny);
  }

  /** Has the file read from further back, or from its first byte on. */
  async #enterEarlier(): Promise<void> {
    if (this.#margin < this.#from) {
      this.#margin *= MARGIN_GROWTH;
      await this.#enter();
      return;
    }
    this.#isRewound = true;
    await this.#source.input.rewind();
    for (const path of this.#paths) await path.restart(true);
  }

  /** Waits while another step would give nothing more than the last one. */
  async #untilNews(): Promise<void> {
    if (this.#hasNews) return;
    await new Promise<void>((resolve) => {
      this.#wake = resolve;
    });
  }

  /** Has the run go on, if it waits for news. */
  #tellNews(): void {
    this.#hasNews = true;
    this.#wake();
  }

  /**
   * Converts up to about `limit`; of the picture only when more `isNeeded`. In a hole
   * that is far ahead, and the sound still needs its silence. Resolves with whether all
   * of the file is converted.
   */
  async #step(isNeeded: boolean, limit: number): Promise<boolean> {
    if (isNeeded && !this.#hasEnded && !(await this.#read(limit))) return false;
    const end = this.#hasEnded;
    if (!this.#sound) return end;
    return this.#sound.convert(end, this.#picture.reached, limit);
  }

  /** Converts the next pictures; resolves with whether it is known where they start. */
  async #read(limit: number): Promise<boolean> {
    const { end, packets } = await this.#source.input.read();
    await this.#take(packets, end);
    if (this.#isTooLate(end)) {
      await this.#enterEarlier();
      return false;
    }
    if (this.#picture.startsAt === null && !end) return false;
    this.#hasEnded = end;
    await this.#picture.convert(end, 0, limit);
    return true;
  }

  /** Hands each packet to the path of its stream, and frees the others. */
  async #take(
    packets: Readonly<Record<number, readonly Pointer[]>>,
    end: boolean,
  ): Promise<void> {
    const paths = this.#paths;
    for (const path of paths) await path.take(packets[path.index] ?? [], end);
    for (const [index, others] of Object.entries(packets)) {
      if (paths.some((path) => path.index === Number(index))) continue;
      for (const packet of others) await this.#libav.av_packet_free_js(packet);
    }
  }

  /** Whether the file was entered behind the position, and can be entered earlier. */
  #isTooLate(end: boolean): boolean {
    if (this.#isRewound) return false;
    const { startsAt } = this.#picture;
    if (startsAt === null) return end;
    const first = this.#source.picture.startsAt + SAME_SECONDS;
    return startsAt > Math.max(this.#from, first);
  }
}
