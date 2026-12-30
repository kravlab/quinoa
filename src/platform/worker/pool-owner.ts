// The dictionary Worker that owns the pool: it answers the calls of its own page
// and those of all other tabs (DICT-2).
import { Dictionaries } from "./dictionaries.ts";
import type {
  CallName,
  DictionaryCalls,
  Reply,
  Request,
} from "./dictionary-protocol.ts";
import { toErrorData, type ErrorData } from "./error-data.ts";
import { isCrash } from "./is-crash.ts";
import { PoolClients, type Send } from "./pool-clients.ts";
import type { TabNames } from "./pool-tabs.ts";
import { SqliteLog } from "./sqlite-log.ts";

/** Who takes part in the calls. */
export interface OwnerOptions {
  readonly names: TabNames;
  /** The id of this Worker. */
  readonly id: string;
  /** Sends a reply to the page of this tab. */
  readonly toPage: Send;
}

/** The dictionaries of the pool for every tab. */
export class PoolOwner {
  readonly #log = new SqliteLog();
  readonly #dictionaries = new Dictionaries(this.#log);
  readonly #options: OwnerOptions;
  /** The other tabs, once the pool is open. */
  #others: PoolClients | null = null;

  /** Opens nothing yet: the first call has to be `open`. */
  constructor(options: OwnerOptions) {
    this.#options = options;
  }

  /** Carries out a call of the page of this tab. */
  take(request: Request): void {
    void this.#answer(request, this.#options.toPage);
  }

  /**
   * Tells every tab that SQLite has crashed, whoever's call it was. The page of
   * this tab comes last, as it ends this Worker then.
   */
  crash(error: ErrorData): void {
    const reply: Reply = { type: "crashed", error };
    this.#others?.end(reply);
    this.#options.toPage(reply);
  }

  /** Carries out a call and sends what comes of it. */
  async #answer(request: Request, send: Send): Promise<void> {
    const { call } = request;
    try {
      const result = await this.#carryOut(request, send);
      send({ type: "done", call, result });
    } catch (cause) {
      const error = toErrorData(this.#log.explain(cause));
      if (isCrash(cause)) this.crash(error);
      else send({ type: "failed", call, error });
    } finally {
      this.#log.report();
    }
  }

  /** Does what a call asks for and gives its result. */
  async #carryOut(
    { call, name, args }: Request,
    send: Send,
  ): Promise<DictionaryCalls[CallName]["result"]> {
    switch (name) {
      case "open": {
        const stored = await this.#dictionaries.open(args);
        this.#others ??= this.#meetOthers();
        return stored;
      }
      case "list":
        return this.#dictionaries.list(args);
      case "import":
        return this.#dictionaries.import(args, (share) =>
          send({ type: "progress", call, share }),
        );
      case "cancel":
        return this.#dictionaries.cancel(args);
      case "find":
        return this.#dictionaries.find(args);
      case "remove":
        return this.#dictionaries.remove(args);
    }
  }

  /** Answers the other tabs from now on. */
  #meetOthers(): PoolClients {
    const { names, id } = this.#options;
    return new PoolClients({
      names,
      id,
      answer: (request, send) => this.#answer(request, send),
      // A failure goes uncaught, as no call is left that could reject with it.
      cancelImport: (imported) =>
        void this.#dictionaries.cancel({ id: imported }),
    });
  }
}
