import type {
  OtherTabs,
  OtherTabsListener,
  TabMessage,
} from "../other-tabs.ts";

/** What arrives in a tab: a message with who sent it, or who has closed. */
type Arrival =
  | { readonly message: TabMessage; readonly from: string }
  | { readonly closed: string };

/** A copy that shares nothing with `message`; core has no structuredClone. */
const copyOf = (message: TabMessage): TabMessage =>
  message.type === "imports"
    ? { ...message, imports: message.imports.map((one) => ({ ...one })) }
    : { ...message };

/** What has been sent to one tab, which hears of it later, as in a browser. */
class Inbox {
  listener: OtherTabsListener | null = null;
  /** Whether the tab hears nothing for now. */
  isHeld = false;
  /** What the tab has not heard yet, in the order in which it was sent. */
  readonly #waiting: Arrival[] = [];
  /** The tabs that it has heard a message from and that have not closed. */
  readonly #known = new Set<string>();

  /** Lets the tab hear this after all that waits before it. */
  add(arrival: Arrival): void {
    this.#waiting.push(arrival);
    void Promise.resolve().then(() => this.#hearNext());
  }

  /** Lets the tab hear all that waits, in its order. */
  release(): void {
    this.isHeld = false;
    for (const arrival of this.#waiting.splice(0)) this.add(arrival);
  }

  /** Drops all that waits. */
  clear(): void {
    this.#waiting.length = 0;
  }

  /** Tells the listener what has waited longest, unless the tab is held. */
  #hearNext(): void {
    if (this.isHeld) return;
    const arrival = this.#waiting.shift();
    // What was dropped is not heard, nor what comes before the tab listens.
    if (!arrival || !this.listener) return;
    if ("closed" in arrival) {
      const { closed } = arrival;
      if (this.#known.delete(closed)) this.listener.closed(closed);
    } else {
      this.#known.add(arrival.from);
      this.listener.message(arrival.message, arrival.from);
    }
  }
}

/** The open tabs of one browser, which reach each other. */
export class FakeTabs {
  /** By the names that the others know them by. */
  readonly #open = new Map<string, Inbox>();
  #opened = 0;

  /** Adds a tab that has just opened; gives its name. */
  add(inbox: Inbox): string {
    this.#opened += 1;
    const name = `tab ${this.#opened}`;
    this.#open.set(name, inbox);
    return name;
  }

  /** Sends to every other tab, if the one with the name `from` is still open. */
  send(message: TabMessage, from: string): void {
    if (!this.#open.has(from)) return;
    for (const [name, inbox] of this.#open) {
      if (name !== from) inbox.add({ message: copyOf(message), from });
    }
  }

  /** Takes the tab with this name out and tells the others. */
  close(name: string): void {
    this.#open.get(name)?.clear();
    this.#open.delete(name);
    for (const inbox of this.#open.values()) inbox.add({ closed: name });
  }
}

/**
 * Stands in for the other tabs in unit tests. Those on the same FakeTabs are the
 * tabs of one browser; without any, the tab is alone.
 */
export class FakeOtherTabs implements OtherTabs {
  /** All tabs of the same browser, for one more of them. */
  readonly tabs: FakeTabs;
  readonly #inbox = new Inbox();
  /** What the others know this tab by. */
  readonly #name: string;

  /** Opens a tab. */
  constructor(tabs = new FakeTabs()) {
    this.tabs = tabs;
    this.#name = tabs.add(this.#inbox);
  }

  /** Puts a copy of the message into the inbox of every other open tab. */
  send(message: TabMessage): void {
    this.tabs.send(message, this.#name);
  }

  /** Hands what arrives at this tab to `listener`. */
  listen(listener: OtherTabsListener): void {
    this.#inbox.listener = listener;
  }

  /**
   * Holds back all that this tab has not heard yet until the returned function is
   * called, as a browser does to a tab that it has frozen.
   */
  holdArrivals(): () => void {
    this.#inbox.isHeld = true;
    return () => this.#inbox.release();
  }

  /**
   * Closes the tab: it sends and hears nothing any more, and the others are told
   * after its last message.
   */
  close(): void {
    this.tabs.close(this.#name);
  }
}
