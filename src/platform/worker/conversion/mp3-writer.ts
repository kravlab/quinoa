// What `FragmentWriter` is for the other codecs, for MP3: Chromium takes its frames one
// behind the other, without a container. That tells no time, so each fragment says where
// it starts.
import {
  FIRST_FRAGMENT_SECONDS,
  FRAGMENT_SECONDS,
  type Chunk,
  type OnFragment,
  type TrackWriter,
} from "./fragment-writer.ts";
import { joinedBytes } from "./joined-bytes.ts";
import { headerOf, silentFrame } from "./mp3-frames.ts";
import { Mp3Packer } from "./mp3-packer.ts";
import type { Mp3Stream } from "./muxed-stream.ts";

/**
 * Samples by which a decoder of MP3 is late. Files count with them, as FFmpeg plays them,
 * but Chromium takes them off; so the frames are put as much later.
 */
const DECODER_DELAY = 529;

/** Gathers the frames of one track from one starting point on. */
export class Mp3Writer implements TrackWriter {
  readonly #onFragment: OnFragment;
  /** Seconds by which the frames are put later than the file says. */
  readonly #delay: number;
  /** How long a frame is heard. */
  readonly #seconds: number;
  readonly #packer = new Mp3Packer();
  #frames: Uint8Array[] = [];
  /** When each of them is heard. */
  #times: number[] = [];
  /** Where the next frame starts; null before the first one. */
  #next: number | null = null;
  #length = FIRST_FRAGMENT_SECONDS;

  /**
   * Hands out a silent frame at once that ends where the sound starts, at `from`. The
   * element learns from it that the track is there, which may have a sound only later;
   * and no hole is left where the frames are put later.
   */
  constructor(
    { header, sampleRate }: Mp3Stream,
    from: number,
    onFragment: OnFragment,
  ) {
    this.#onFragment = onFragment;
    this.#delay = DECODER_DELAY / sampleRate;
    this.#seconds = headerOf(header, 0)!.seconds;
    const start = from - this.#seconds + this.#delay;
    onFragment(silentFrame(header), from, [], start);
  }

  /** Takes frames from `Mp3Reservoir`, which follow on those before without a hole. */
  async add({ data, time }: Chunk): Promise<void> {
    this.#next ??= time;
    this.#gather(this.#packer.add(data));
    if (this.#frames.length * this.#seconds >= this.#length) this.#handOut();
  }

  /** Hands out everything, as no frame follows. */
  async finish(): Promise<void> {
    this.#gather(this.#packer.finish());
    if (this.#frames.length > 0) this.#handOut();
  }

  /** Has `frames` wait for their fragment. */
  #gather(frames: readonly Uint8Array[]): void {
    for (const frame of frames) {
      this.#frames.push(frame);
      this.#times.push(this.#next!);
      this.#next! += this.#seconds;
    }
  }

  /** Gives away the frames that wait. */
  #handOut(): void {
    const times = this.#times.splice(0);
    const bytes = joinedBytes(this.#frames.splice(0));
    this.#onFragment(bytes, this.#next!, times, times[0]! + this.#delay);
    this.#length = FRAGMENT_SECONDS;
  }

  /** Holds nothing that has to be freed. */
  async close(): Promise<void> {}
}
