// The dictionary Worker of a tab that does not own the pool: it passes the calls
// of its page to the owner, and the replies back (DICT-2).
import type { OpenRequest, Reply, Request } from "./dictionary-protocol.ts";
import type { ForwardedCall, TabNames } from "./pool-tabs.ts";
import { untilDelivered, untilFreed } from "./tab-life.ts";

/** Who takes part in the calls. */
export interface ProxyOptions {
  readonly names: TabNames;
  /** The id of this Worker. */
  readonly id: string;
  /** The id of the one that owns the pool. */
  readonly owner: string;
  /** Sends a reply to the page of this tab. */
  toPage(reply: Reply): void;
}

/** The way to one owner of the pool. */
export class OwnerProxy {
  readonly #options: ProxyOptions;
  readonly #toOwner: BroadcastChannel;
  readonly #fromOwner: BroadcastChannel;
  /** Whether the owner has answered `open`. */
  #isOpen = false;

  /** Calls nothing yet: the first call has to be `open`. */
  constructor(options: ProxyOptions) {
    this.#options = options;
    const { names, id, owner } = options;
    this.#toOwner = new BroadcastChannel(names.inbox(owner));
    this.#fromOwner = new BroadcastChannel(names.inbox(id));
  }

  /**
   * Has the owner carry out `open`, and follows it from then on. Resolves with
   * false when the owner was gone before it answered: the page has heard nothing
   * then, and another owner has to be found.
   */
  open(request: OpenRequest): Promise<boolean> {
    const { names, owner, toPage } = this.#options;
    return new Promise((resolve, reject) => {
      this.#fromOwner.addEventListener(
        "message",
        ({ data }: MessageEvent<Reply>) => {
          if (!this.#isOpen) {
            // A crash of somebody else's call: the owner is about to end.
            if (data.type === "crashed") return;
            this.#isOpen = true;
            resolve(true);
          }
          toPage(data);
        },
      );
      untilFreed(names.lifeLock(owner))
        // What the owner sent last still counts, as the end of a call or a crash.
        .then(untilDelivered)
        .then(() => {
          if (this.#isOpen) toPage({ type: "owner-lost" });
          else {
            this.#toOwner.close();
            this.#fromOwner.close();
            resolve(false);
          }
        })
        .catch(reject);
      this.take(request);
    });
  }

  /** Has the owner carry out a call. */
  take(request: Request): void {
    const call: ForwardedCall = { from: this.#options.id, request };
    this.#toOwner.postMessage(call);
  }
}
