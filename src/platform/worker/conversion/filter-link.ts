// The conversion Worker's end of the line to one filter Worker.
import { fromErrorData } from "../error-data.ts";
import type {
  FilterAnswer,
  FilteredPicture,
  FilterRequest,
} from "./filter-messages.ts";

/** A message that was sent, with what came of it. */
export interface Sent {
  readonly run: number;
  /** null until the answer is there. */
  pictures: readonly FilteredPicture[] | null;
}

/** One filter Worker, which answers every message once, in their order. */
export class FilterLink {
  readonly #worker: Worker;
  readonly #waiting: Sent[] = [];
  readonly #onAnswer: (sent: Sent, buffer: ArrayBuffer | null) => void;
  readonly #onFailure: (error: Error) => void;

  /**
   * Starts the Worker. `onAnswer` gets every message that was sent once its pictures
   * are in it, with the buffer that came back; `onFailure` why no more answer comes.
   */
  constructor(
    onAnswer: (sent: Sent, buffer: ArrayBuffer | null) => void,
    onFailure: (error: Error) => void,
  ) {
    this.#onAnswer = onAnswer;
    this.#onFailure = onFailure;
    // Written out in one expression so that Vite finds and bundles the entry.
    this.#worker = new Worker(new URL("./filter-worker.ts", import.meta.url), {
      type: "module",
    });
    this.#worker.addEventListener(
      "message",
      ({ data }: MessageEvent<FilterAnswer>) => this.#receive(data),
    );
    this.#worker.addEventListener("error", (event) => {
      event.preventDefault();
      // A script that does not load gives an event without a message.
      const message = event.message ?? "Its script did not load.";
      this.#onFailure(new Error(`A filter Worker failed. ${message}`));
    });
  }

  /** How many messages wait for their answers. */
  get waiting(): number {
    return this.#waiting.length;
  }

  /** Sends `request`; its pictures come into what this gives. */
  send(request: FilterRequest): Sent {
    const sent: Sent = { run: request.run, pictures: null };
    this.#waiting.push(sent);
    const transfer = request.type === "picture" ? [request.picture.buffer] : [];
    this.#worker.postMessage(request, transfer);
    return sent;
  }

  /** Hands an answer to the message it belongs to, which is the oldest. */
  #receive({ pictures, buffer, error }: FilterAnswer): void {
    const sent = this.#waiting.shift();
    if (sent) {
      sent.pictures = pictures;
      this.#onAnswer(sent, buffer);
    }
    if (error) this.#onFailure(fromErrorData(error));
  }
}
