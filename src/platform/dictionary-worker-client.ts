// The page's side of the protocol of the dictionary Worker (ARCH-24): it turns
// calls into messages and the replies back into what the calls settle with.
import { LookupFailure } from "../core/dictionaries/dictionary-store.ts";
import type {
  CallName,
  DictionaryCalls,
  Reply,
  Request,
} from "./worker/dictionary-protocol.ts";
import { fromErrorData } from "./worker/error-data.ts";

/** What waits for the end of a call. */
interface Pending {
  /** Takes the result of the call by its name, which the types cannot follow. */
  resolve(result: never): void;
  reject(cause: Error): void;
  onProgress(share: number): void;
}

/** Why the Worker did not start, as far as its `error` event tells. */
function startFailure(event: Event): Error {
  // A script that does not load gives an event without a message.
  const { message = "Its script did not load." } = event as ErrorEvent;
  return new Error(`The dictionary Worker did not start. ${message}`);
}

/** What ended a Worker that had started, as far as its `error` event tells. */
function lateError(event: Event): Error {
  const { message = "It gave no reason." } = event as ErrorEvent;
  return new Error(message);
}

/** Why no call can succeed after a crash of the Worker. */
const crash = (cause: Error) =>
  new LookupFailure("crashed", "The dictionary Worker crashed.", { cause });

/** One dictionary Worker with the calls to it that have not ended. */
export class DictionaryWorkerClient {
  readonly #worker: Worker;
  readonly #onUncaughtError: (cause: Error) => void;
  readonly #pending = new Map<number, Pending>();
  #calls = 0;
  /** Why no call can succeed any more. */
  #ended: Error | null = null;
  /**
   * Told when the Worker crashes or loses the tab that does the work for it
   * (DICT-2), before the calls that wait reject. Set once there is something to
   * lose, so that a crash before that tells nobody.
   */
  onCrash: (cause: LookupFailure) => void = () => {};

  /**
   * Starts the Worker. Its uncaught errors go to `onUncaughtError`; when it
   * cannot start, every call rejects instead.
   */
  constructor(onUncaughtError: (cause: Error) => void) {
    this.#onUncaughtError = onUncaughtError;
    // Written out in one expression so that Vite finds and bundles the entry.
    this.#worker = new Worker(
      new URL("./worker/dictionary-worker.ts", import.meta.url),
      { type: "module" },
    );
    let hasStarted = false;
    this.#worker.addEventListener(
      "message",
      ({ data }: MessageEvent<Reply>) => {
        hasStarted = true;
        this.#receive(data);
      },
    );
    // Once the Worker has started, it ends the event of every error itself, so
    // that one that still comes is a crash.
    this.#worker.addEventListener("error", (event) => {
      // The calls tell of it, so the window need not.
      event.preventDefault();
      this.end(hasStarted ? crash(lateError(event)) : startFailure(event));
    });
  }

  /** Whether no call can succeed any more. */
  get hasEnded(): boolean {
    return this.#ended !== null;
  }

  /** Calls `name` in the Worker; rejects with what it failed with there. */
  call<Name extends CallName>(
    name: Name,
    args: DictionaryCalls[Name]["args"],
    onProgress: (share: number) => void = () => {},
  ): Promise<DictionaryCalls[Name]["result"]> {
    return new Promise((resolve, reject) => {
      if (this.#ended) {
        reject(this.#ended);
        return;
      }
      const call = (this.#calls += 1);
      this.#pending.set(call, { resolve, reject, onProgress });
      this.#worker.postMessage({ call, name, args } as Request);
    });
  }

  /** Stops the Worker; every call, also a later one, rejects with `cause`. */
  end(cause: Error): void {
    if (this.#ended) return;
    this.#ended = cause;
    this.#worker.terminate();
    // Only a crash and a loss are LookupFailures; closing the store is none.
    if (cause instanceof LookupFailure) this.onCrash(cause);
    for (const { reject } of this.#pending.values()) reject(cause);
    this.#pending.clear();
  }

  /** Hands a message of the Worker to the call it belongs to. */
  #receive(reply: Reply): void {
    if (reply.type === "uncaught") {
      this.#onUncaughtError(fromErrorData(reply.error));
      return;
    }
    if (reply.type === "crashed") {
      this.end(crash(fromErrorData(reply.error)));
      return;
    }
    if (reply.type === "owner-lost") {
      this.end(new LookupFailure("owner-lost", "The tab that did it is gone."));
      return;
    }
    const pending = this.#pending.get(reply.call);
    // A message that was on its way when the Worker was stopped.
    if (!pending) return;
    if (reply.type === "progress") {
      pending.onProgress(reply.share);
      return;
    }
    this.#pending.delete(reply.call);
    if (reply.type === "done") pending.resolve(reply.result as never);
    else pending.reject(fromErrorData(reply.error));
  }
}
