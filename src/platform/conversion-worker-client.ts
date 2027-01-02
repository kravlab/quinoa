// The page's side of the messages of the conversion Worker (ADR 0005).
import { VideoOpenError } from "../core/player-engine.ts";
import type {
  ConversionReply,
  ConversionRequest,
  OpenedFile,
  TrackKind,
} from "./worker/conversion/conversion-messages.ts";
import { onWorkerFailure } from "./worker/conversion/worker-failure.ts";
import { fromErrorData } from "./worker/error-data.ts";

/** What a client tells while the newest run goes on. */
export interface ConversionListener {
  /**
   * The next bytes of a track, which then reaches to `to` seconds, and the times of the
   * keyframes in them; besides, where they are to be put if they do not tell.
   */
  fragment(
    kind: TrackKind,
    bytes: Uint8Array<ArrayBuffer>,
    to: number,
    keyframes: readonly number[],
    start: number | undefined,
  ): void;
  /** All up to the end of the file has been given. */
  done(): void;
  /** Nothing more comes of the run; after an opening that failed it is not told. */
  failed(cause: Error): void;
}

/** One conversion Worker with the file that it converts. */
export class ConversionWorkerClient {
  readonly #worker: Worker;
  readonly #listener: ConversionListener;
  /** Waits for the file to be opened; null before and after that. */
  #opening: {
    readonly resolve: (opened: OpenedFile) => void;
    readonly reject: (cause: Error) => void;
  } | null = null;
  /** The number of the newest run. What an older one gave is passed over. */
  #run = 0;

  /** Starts the Worker. */
  constructor(listener: ConversionListener) {
    this.#listener = listener;
    // Written out in one expression so that Vite finds and bundles the entry.
    this.#worker = new Worker(
      new URL("./worker/conversion/conversion-worker.ts", import.meta.url),
      { type: "module" },
    );
    this.#worker.addEventListener(
      "message",
      ({ data }: MessageEvent<ConversionReply>) => this.#receive(data),
    );
    onWorkerFailure(this.#worker, "The conversion Worker", (error) =>
      this.#fail(error),
    );
  }

  /** Sends one message. */
  #send(request: ConversionRequest): void {
    this.#worker.postMessage(request);
  }

  /**
   * Opens `file`, of whose Audio tracks those with the numbers in `defaultAudio` are
   * the default ones. Rejects with a VideoOpenError. Called once.
   */
  open(file: File, defaultAudio: readonly number[]): Promise<OpenedFile> {
    return new Promise((resolve, reject) => {
      this.#opening = { resolve, reject };
      this.#send({ type: "open", file, defaultAudio });
    });
  }

  /** Converts from `from` seconds on, in the place of the run before. */
  convert(from: number): void {
    this.#run += 1;
    this.#send({ type: "convert", run: this.#run, from });
  }

  /** Tells where playback stands, in seconds. */
  moveTo(time: number): void {
    this.#send({ type: "position", time });
  }

  /** Stops the Worker, and with it the filter Workers that it has started. */
  end(): void {
    this.#worker.terminate();
  }

  /** Tells whoever waits that the Worker is of no use any more. */
  #fail(cause: Error): void {
    if (this.#opening) {
      this.#refuse(new VideoOpenError("unsupported", { cause }));
    } else {
      this.#listener.failed(cause);
    }
  }

  /** Ends the opening with an error. */
  #refuse(error: VideoOpenError): void {
    this.#opening?.reject(error);
    this.#opening = null;
  }

  /** Hands a message of the Worker to whoever waits for it. */
  #receive(reply: ConversionReply): void {
    switch (reply.type) {
      case "ask-playable": {
        const { mimeType } = reply;
        // A browser without Media Source Extensions plays none (D9).
        const isPlayable =
          "MediaSource" in window && MediaSource.isTypeSupported(mimeType);
        this.#send({ type: "playable", mimeType, isPlayable });
        break;
      }
      case "opened":
        this.#opening?.resolve(reply.opened);
        this.#opening = null;
        break;
      case "refused": {
        const cause = fromErrorData(reply.error);
        this.#refuse(new VideoOpenError(reply.reason, { cause }));
        break;
      }
      case "fragment":
        if (reply.run === this.#run) {
          const { kind, bytes, to, keyframes, start } = reply;
          this.#listener.fragment(kind, bytes, to, keyframes, start);
        }
        break;
      case "done":
        if (reply.run === this.#run) this.#listener.done();
        break;
      case "failed":
        if (reply.run === this.#run) this.#fail(fromErrorData(reply.error));
        break;
      case "crashed":
      case "uncaught":
        this.#fail(fromErrorData(reply.error));
        break;
    }
  }
}
