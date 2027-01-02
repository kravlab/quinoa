// One track that is encoded again: a WebCodecs encoder and the muxer behind it.
import type { EncoderChoice } from "./encoder-choice.ts";
import {
  FragmentWriter,
  type Chunk,
  type OnFragment,
} from "./fragment-writer.ts";
import type { LibAv } from "./libav.ts";
import type { EncodedStream } from "./muxed-stream.ts";
import { streamHeader } from "./stream-header.ts";

/** How long to wait for an encoder before looking again, in ms. */
const LOOK_AGAIN_MS = 50;

/** What every encoder of WebCodecs can do besides encoding. */
type AnyEncoder = Pick<
  VideoEncoder,
  "encodeQueueSize" | "state" | "flush" | "close"
> &
  EventTarget;

/** What an encoder of either kind is made with. */
export interface EncoderInit {
  output(
    chunk: EncodedVideoChunk | EncodedAudioChunk,
    metadata?: EncodedVideoChunkMetadata | EncodedAudioChunkMetadata,
  ): void;
  error(error: DOMException): void;
}

/** What the track is made of. */
interface Parts<Encoder> {
  readonly libav: LibAv;
  readonly choice: EncoderChoice<unknown>;
  /** What the muxer must know of what is encoded. */
  readonly stream: Pick<EncodedStream, "picture" | "sampleRate">;
  /** Seconds at which the track starts. */
  readonly from: number;
  readonly onFragment: OnFragment;
  /** Something has come out of the encoder, for the next `write`. */
  readonly onEncoded: () => void;
  /** Makes the encoder, configured as the choice says. */
  readonly start: (init: EncoderInit) => Encoder;
}

/** Takes the chunks of an encoder, and hands them out as fragments. */
export class EncodedTrack<Encoder extends AnyEncoder> {
  readonly encoder: Encoder;
  readonly #parts: Parts<Encoder>;
  /** What came out of the encoder since the last `write`; that may be at any moment. */
  readonly #chunks: Chunk[] = [];
  #config: VideoDecoderConfig | AudioDecoderConfig | null = null;
  #writer: FragmentWriter | null = null;
  #failure: DOMException | null = null;

  /** Starts the encoder; the muxer waits for what that tells of its stream. */
  constructor(parts: Parts<Encoder>) {
    this.#parts = parts;
    this.encoder = parts.start({
      output: (chunk, metadata) => {
        this.#config ??= metadata?.decoderConfig ?? null;
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.#chunks.push({
          data,
          isKey: chunk.type === "key",
          time: chunk.timestamp / 1e6 - parts.choice.delay,
          length: (chunk.duration ?? 0) / 1e6,
        });
        parts.onEncoded();
      },
      error: (error) => {
        this.#failure ??= error;
        parts.onEncoded();
      },
    });
  }

  /** Throws the error of the encoder, if there was one. */
  #throwFailure(): void {
    if (this.#failure) throw this.#failure;
  }

  /** Waits until at most `limit` inputs wait in the encoder. */
  async room(limit: number): Promise<void> {
    this.#throwFailure();
    while (this.encoder.encodeQueueSize > limit) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, LOOK_AGAIN_MS);
        /** The encoder has taken one. */
        const go = () => {
          clearTimeout(timer);
          resolve();
        };
        this.encoder.addEventListener("dequeue", go, { once: true });
      });
      this.#throwFailure();
    }
  }

  /** Writes what has come so far; at the `end` all that the encoder holds as well. */
  async write(end: boolean): Promise<void> {
    if (end) await this.encoder.flush();
    this.#throwFailure();
    for (const chunk of this.#chunks.splice(0)) {
      this.#writer ??= await this.#openWriter(chunk.data);
      await this.#writer.add(chunk);
    }
    if (end) await this.#writer?.finish();
  }

  /** Opens the muxer with what the encoder said of its stream. */
  #openWriter(first: Uint8Array<ArrayBuffer>): Promise<FragmentWriter> {
    const { libav, choice, stream, from, onFragment } = this.#parts;
    const { codec, container } = choice;
    if (!this.#config) {
      throw new Error("The encoder told nothing of its stream.");
    }
    const header = streamHeader(codec, this.#config, first);
    const encoded = { codec, container, header, ...stream };
    return FragmentWriter.open(libav, encoded, from, onFragment);
  }

  /** Closes the encoder and the muxer. */
  async close(): Promise<void> {
    if (this.encoder.state !== "closed") this.encoder.close();
    await this.#writer?.close();
  }
}
