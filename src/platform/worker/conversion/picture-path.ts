// The way of a picture that the browser cannot decode: decoded, deinterlaced and
// encoded again.
import { EncodedTrack } from "./encoded-track.ts";
import type { EncoderChoice } from "./encoder-choice.ts";
import type { FilterTeam } from "./filter-team.ts";
import type { OnFragment } from "./fragment-writer.ts";
import type { Fraction, LibAv, Pointer } from "./libav.ts";
import type { OutputShape } from "./picture-copies.ts";
import type {
  Picture,
  PictureDecoder,
  PictureShape,
} from "./picture-decoder.ts";
import type { TrackPath } from "./track-path.ts";

/** Pictures that may wait in the encoder. */
const MOST_WAITING = 6;

/** Seconds from one keyframe to the next at least. */
export const KEYFRAME_SECONDS = 1;

/** FFmpeg's AV_FRAME_FLAG_KEY. */
const FLAG_KEY = 2;

/** Two times that are less than this apart are the same one. */
const SAME_SECONDS = 1e-4;

/** How the pictures of a file are encoded. */
export interface PictureOutput {
  readonly choice: EncoderChoice<VideoEncoderConfig>;
  readonly shape: OutputShape;
  /** Width by height of one pixel that is encoded. */
  readonly pixel: Fraction;
}

/** The size that pictures like `shape` are encoded at: even, as 4:2:0 needs it. */
export function outputOf({
  width,
  height,
  pixel,
  rate,
}: PictureShape): Omit<PictureOutput, "choice"> {
  const shape = { width: even(width), height: even(height), rate };
  // The shape of a pixel makes up for the rounding.
  const across = pixel[0] * width * shape.height;
  const down = pixel[1] * height * shape.width;
  const divisor = greatestDivisor(across, down);
  return { shape, pixel: [across / divisor, down / divisor] };
}

/** The nearest even length that is not 0. */
const even = (length: number) => Math.max(2, 2 * Math.round(length / 2));

/** The greatest number that divides both. */
const greatestDivisor = (a: number, b: number): number =>
  b === 0 ? a : greatestDivisor(b, a % b);

/** The picture from the position `from` on. */
export class PicturePath implements TrackPath {
  readonly #libav: LibAv;
  readonly #decoder: PictureDecoder;
  readonly #team: FilterTeam;
  readonly #track: EncodedTrack<VideoEncoder>;
  readonly #from: number;
  /** Seconds that one picture lasts. */
  readonly #length: number;
  #taken: Picture[] = [];
  /** A keyframe has come, without which those after it are only remains of pictures. */
  #isWhole = false;
  /** The last picture that ends before `from`, for a position behind the last one. */
  #before: Picture | null = null;
  #hasFiltered = false;
  #lastKeyframe = -Infinity;
  #lastTime = -Infinity;
  startsAt: number | null = null;
  reached: number;

  /** `team` serves this path until it is closed. */
  constructor(parts: {
    libav: LibAv;
    decoder: PictureDecoder;
    team: FilterTeam;
    output: PictureOutput;
    from: number;
    onFragment: OnFragment;
    onEncoded: () => void;
  }) {
    const { libav, output, from, onFragment, onEncoded } = parts;
    const { choice, shape, pixel } = output;
    this.#libav = libav;
    this.#decoder = parts.decoder;
    this.#team = parts.team;
    this.#from = from;
    this.#length = 1 / shape.rate;
    this.reached = from;
    this.#team.start(shape);
    this.#track = new EncodedTrack({
      ...{ libav, choice, from, onEncoded },
      stream: { picture: { ...shape, pixel } },
      onFragment: (bytes, to, keyframes) => {
        this.reached = to;
        onFragment(bytes, to, keyframes);
      },
      start: (init) => {
        const encoder = new VideoEncoder(init);
        encoder.configure(choice.config);
        return encoder;
      },
    });
  }

  /** The index of the stream in the file. */
  get index(): number {
    return this.#decoder.index;
  }

  /** Decodes at once, as only the pictures tell where the file was entered. */
  async take(packets: readonly Pointer[], end: boolean): Promise<void> {
    const pictures = await this.#decoder.decode(packets, end);
    for (const picture of pictures) {
      this.#isWhole ||= await this.#isKeyframe(picture);
      if (this.#isWhole) {
        this.startsAt ??= picture.time;
        this.#taken.push(picture);
      } else {
        // Behind the position the file was entered too late, whatever follows.
        if (picture.time > this.#from) this.startsAt ??= picture.time;
        await this.#decoder.free(picture);
      }
    }
  }

  /** Whether `picture` is made from no other one. */
  async #isKeyframe({ pointer }: Picture): Promise<boolean> {
    return ((await this.#libav.AVFrame_flags(pointer)) & FLAG_KEY) !== 0;
  }

  /** Forgets the pictures, and has the decoder do so. */
  async restart(takesAny: boolean): Promise<void> {
    await this.#freeTaken();
    this.startsAt = null;
    this.#isWhole = takesAny;
    await this.#decoder.restart(this.#from);
  }

  /** Encodes the pictures that the filter Workers are done with by now. */
  async convert(end: boolean): Promise<boolean> {
    for (const picture of this.#taken.splice(0)) {
      // Deinterlacing looks at the picture before, so that one is kept as well.
      if (picture.time + 2 * this.#length >= this.#from) {
        await this.#filterBefore(picture.time);
        await this.#filter(picture);
      } else {
        if (this.#before) await this.#decoder.free(this.#before);
        this.#before = picture;
      }
    }
    if (end) {
      if (!this.#hasFiltered && this.#before) {
        await this.#filter(this.#before);
        this.#before = null;
      }
      await this.#team.finish();
    }
    await this.#encodeFiltered(end);
    await this.#track.write(end);
    return end;
  }

  /**
   * In a hole of the file, which ends at `time`, the last picture before it is the one
   * that is still shown at the position.
   */
  async #filterBefore(time: number): Promise<void> {
    const before = this.#before;
    if (this.#hasFiltered || !before || time <= this.#from + SAME_SECONDS) {
      return;
    }
    this.#before = null;
    await this.#filter({ ...before, time: this.#from });
  }

  /** Hands a picture to the filter Workers, and frees it. */
  async #filter(picture: Picture): Promise<void> {
    this.#hasFiltered = true;
    await this.#team.add(this.#libav, picture);
    await this.#decoder.free(picture);
  }

  /** Encodes what comes back from the filter Workers from `from` on. */
  async #encodeFiltered(end: boolean): Promise<void> {
    const filtered = this.#team.take();
    try {
      for (const [index, { frame, time }] of filtered.entries()) {
        const isShown = time + this.#length > this.#from + SAME_SECONDS;
        // Behind the last picture that one goes on to be shown.
        const isLast = end && index === filtered.length - 1;
        const isNeeded = isLast && this.#lastTime === -Infinity;
        if (isShown || isNeeded) await this.#encode(frame, time);
      }
    } finally {
      for (const { frame } of filtered) frame.close();
    }
  }

  /** Encodes one picture. */
  async #encode(frame: VideoFrame, time: number): Promise<void> {
    const isFirst = this.#lastTime === -Infinity;
    // The first picture is there from the position asked for on (D8).
    const at = isFirst ? this.#from : time;
    // Timestamps that go back are an error of the file.
    if (at <= this.#lastTime) return;
    this.#lastTime = at;
    const keyFrame = at - this.#lastKeyframe >= KEYFRAME_SECONDS;
    if (keyFrame) this.#lastKeyframe = at;
    await this.#track.room(MOST_WAITING);
    const timestamp = Math.round(at * 1e6);
    const { duration } = frame;
    const picture = new VideoFrame(frame, {
      timestamp,
      ...(duration !== null && { duration }),
    });
    this.#track.encoder.encode(picture, { keyFrame });
    picture.close();
  }

  /** Frees the pictures that were not handed on. */
  async #freeTaken(): Promise<void> {
    const before = this.#before ? [this.#before] : [];
    this.#before = null;
    for (const picture of [...before, ...this.#taken.splice(0)]) {
      await this.#decoder.free(picture);
    }
  }

  /** Frees the encoder, the muxer and what the filter Workers still have. */
  async close(): Promise<void> {
    this.#team.drop();
    await this.#freeTaken();
    await this.#track.close();
  }
}
