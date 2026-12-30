// The other tabs as the owner of the pool sees them (DICT-2): it takes their
// calls, and notices when one of them is gone.
import type { Reply, Request } from "./dictionary-protocol.ts";
import type { Announcement, ForwardedCall, TabNames } from "./pool-tabs.ts";
import { untilFreed } from "./tab-life.ts";

/** Sends a reply to the page that has called. */
export type Send = (reply: Reply) => void;

/** What the owner does for them. */
export interface PoolClientsOptions {
  readonly names: TabNames;
  /** The id of the owner. */
  readonly id: string;
  /** Carries out a call, sends what comes of it and resolves then. */
  answer(request: Request, send: Send): Promise<void>;
  /** Cancels the import of the dictionary with this id, as its tab is gone. */
  cancelImport(id: string): void;
}

/** One of them. */
interface Tab {
  readonly channel: BroadcastChannel;
  /** The ids of the dictionaries whose imports it has not seen the end of. */
  readonly imports: Set<string>;
}

/** Every tab that has called, for as long as it is there. */
export class PoolClients {
  readonly #options: PoolClientsOptions;
  /** By the ids of their Workers. */
  readonly #tabs = new Map<string, Tab>();
  /** The channel for their calls. */
  readonly #calls: BroadcastChannel;
  /** The channel on which they ask who owns the pool. */
  readonly #everyone: BroadcastChannel;

  /** Takes calls and tells all tabs so. To be made once the pool is open. */
  constructor(options: PoolClientsOptions) {
    this.#options = options;
    const { names, id } = options;
    this.#calls = new BroadcastChannel(names.inbox(id));
    this.#calls.addEventListener(
      "message",
      ({ data }: MessageEvent<ForwardedCall>) => this.#take(data),
    );
    this.#everyone = new BroadcastChannel(names.everyone);
    /** Tells all tabs who owns the pool, so that they send their calls here. */
    const announce = () =>
      this.#everyone.postMessage({ type: "owner", id } satisfies Announcement);
    this.#everyone.addEventListener(
      "message",
      ({ data }: MessageEvent<Announcement>) => {
        if (data.type === "who") announce();
      },
    );
    announce();
  }

  /**
   * Sends `last` to every tab and has nothing to do with them any more: a tab that
   * asks for the owner from now on waits for the next one.
   */
  end(last: Reply): void {
    this.#calls.close();
    this.#everyone.close();
    for (const { channel } of this.#tabs.values()) channel.postMessage(last);
    this.#tabs.clear();
  }

  /** Has the owner carry out a call. */
  async #take({ from, request }: ForwardedCall): Promise<void> {
    const { name, args } = request;
    // A tab begins with `open`, so that another call of a tab that is not known
    // came after its end.
    const tab =
      this.#tabs.get(from) ?? (name === "open" ? this.#greet(from) : null);
    if (!tab) return;
    if (name === "import") tab.imports.add(args.id);
    await this.#options.answer(request, (reply) => {
      // Nobody reads what a tab is sent that is gone.
      if (this.#tabs.has(from)) tab.channel.postMessage(reply);
    });
    if (name === "import") tab.imports.delete(args.id);
  }

  /** Gets to know a tab, and forgets it once it is gone. */
  #greet(from: string): Tab {
    const { names, cancelImport } = this.#options;
    const channel = new BroadcastChannel(names.inbox(from));
    const tab: Tab = { channel, imports: new Set() };
    this.#tabs.set(from, tab);
    void untilFreed(names.lifeLock(from)).then(() => {
      this.#tabs.delete(from);
      channel.close();
      for (const id of tab.imports) cancelImport(id);
    });
    return tab;
  }
}
