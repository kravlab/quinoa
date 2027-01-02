// The way of a picture that the browser can decode (D10): its packets stay as they are.
// The element decodes from the keyframe before the position by itself.
import { FragmentWriter, type OnFragment } from "./fragment-writer.ts";
import { H264Order } from "./h264-order.ts";
import type { LibAv, Pointer } from "./libav.ts";
import { PictureOrder, type TimedPicture } from "./picture-order.ts";
import type { Repackaging } from "./repackaging.ts";
import { takeOut } from "./stored-packet.ts";
import type { PathStart, TrackPath } from "./track-path.ts";

/** Tells the order in which the pictures of a stream are shown from their content. */
function rankOfPictures({ stream, header }: Repackaging) {
  if (stream.codec === "h264" && header) {
    const order = new H264Order(header);
    return (data: Uint8Array) => order.next(data);
  }
  // In the order of decoding.
  let count = 0;
  return () => (count += 1);
}

/** The picture from the last keyframe before the position `from` on. */
export class RepackagedPicture implements TrackPath {
  readonly #libav: LibAv;
  readonly #repackaging: Repackaging;
  readonly #from: number;
  readonly #onFragment: OnFragment;
  #writer: FragmentWriter | null = null;
  #order: PictureOrder;
  /** What is not written yet, in the order of decoding. */
  #pictures: TimedPicture[] = [];
  #hasKey = false;
  /** When the keyframe is shown that the track starts with; null before it is known. */
  #first: number | null = null;
  startsAt: number | null = null;
  reached: number;

  /** Starts nothing before packets come. */
  constructor(repackaging: Repackaging, start: PathStart) {
    this.#repackaging = repackaging;
    this.#libav = start.libav;
    this.#from = start.from;
    this.#onFragment = start.onFragment;
    this.#order = new PictureOrder(rankOfPictures(repackaging));
    this.reached = start.from;
  }

  /** The index of the stream in the file. */
  get index(): number {
    return this.#repackaging.index;
  }

  /** Passes over what comes before the first keyframe, as nothing can show it. */
  async take(packets: readonly Pointer[], end: boolean): Promise<void> {
    const { origin } = this.#repackaging;
    for (const packet of await takeOut(this.#libav, packets, origin)) {
      this.#hasKey ||= packet.isKey;
      if (this.#hasKey) this.#pictures.push(...this.#order.add(packet));
    }
    if (end) this.#pictures.push(...this.#order.finish());
    this.startsAt ??= this.#pictures[0]?.time ?? null;
  }

  /** Forgets the pictures. */
  async restart(): Promise<void> {
    this.#order = new PictureOrder(rankOfPictures(this.#repackaging));
    this.#pictures = [];
    this.#hasKey = false;
    this.startsAt = null;
  }

  /** Writes the pictures once it is known which keyframe is the last one in time. */
  async convert(end: boolean): Promise<boolean> {
    if (this.#first === null && !this.#findFirst(end)) return false;
    const { stream } = this.#repackaging;
    this.#writer ??= await FragmentWriter.open(
      this.#libav,
      stream,
      this.#from,
      (bytes, to, keyframes) => {
        this.reached = to;
        this.#onFragment(bytes, to, keyframes);
      },
    );
    for (const picture of this.#pictures.splice(0)) {
      // Made from pictures before the keyframe, which the element does not get.
      if (!picture.isKey && picture.time < this.#first!) continue;
      await this.#writer.add(picture);
    }
    if (end) await this.#writer.finish();
    return end;
  }

  /**
   * Passes over the pictures before the last keyframe that is shown by the position.
   * Resolves with whether it is known by now.
   */
  #findFirst(end: boolean): boolean {
    const from = this.#from;
    const last = this.#pictures.findLastIndex(
      ({ isKey, time }) => isKey && time <= from,
    );
    this.#pictures.splice(0, last);
    // A keyframe is never shown before it is decoded, so none in time comes any more.
    const isKnown = this.#pictures.some(({ decodeTime }) => decodeTime > from);
    if (!isKnown && !end) return false;
    const [first] = this.#pictures;
    this.#first = first?.time ?? from;
    if (first && first.time > from) {
      // The file starts with sound alone. Playback would wait for a picture there.
      const decodeTime = Math.min(first.decodeTime, from);
      const length = first.time + first.length - from;
      this.#pictures[0] = { ...first, time: from, decodeTime, length };
    }
    return true;
  }

  /** Frees the muxer. */
  async close(): Promise<void> {
    await this.#writer?.close();
  }
}
