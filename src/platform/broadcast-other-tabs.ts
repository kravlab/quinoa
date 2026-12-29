// OtherTabs of core on a BroadcastChannel (ARCH-25). A page that ends tells nobody,
// but the browser frees its Web Locks, by which the others notice.
import type { OtherTabs, TabMessage } from "../core/other-tabs.ts";
import { holdIfFree, untilDelivered, untilFreed } from "./worker/tab-life.ts";

/** What goes over the channel: a message with the id of the tab that sent it. */
interface Sent {
  readonly from: string;
  readonly message: TabMessage;
}

/**
 * One is enough for the page. Tabs reach those with the same `name`. When the browser
 * refuses a lock, that is an uncaught error: without its own lock the page sends
 * nothing, without that of another tab it does not hear that this one has closed.
 */
export function createOtherTabs({
  name = "quinoa: tabs",
}: { readonly name?: string } = {}): OtherTabs {
  const id = crypto.randomUUID();
  const channel = new BroadcastChannel(name);
  /**
   * The lock that the tab with this id holds before anybody hears of it and as long
   * as it lives.
   */
  const lifeLock = (tab: string) => `${name}: life of ${tab}`;
  /** What was sent before the lock was granted; null from then on. */
  let early: Sent[] | null = [];
  void holdIfFree(lifeLock(id)).then(() => {
    for (const sent of early ?? []) channel.postMessage(sent);
    early = null;
  });

  return {
    send(message) {
      const sent: Sent = { from: id, message };
      // The caller may change what it has sent before it goes out.
      if (early) early.push(structuredClone(sent));
      // At once: a page can end right after this call, as when the user leaves it.
      else channel.postMessage(sent);
    },
    listen(listener) {
      /** The ids of the tabs that a message came from and that have not closed. */
      const known = new Set<string>();
      /** Tells the listener once this tab has closed. */
      const follow = async (tab: string) => {
        await untilFreed(lifeLock(tab));
        // What the tab sent last still counts.
        await untilDelivered();
        known.delete(tab);
        listener.closed(tab);
      };
      channel.addEventListener("message", ({ data }: MessageEvent<Sent>) => {
        const { from, message } = data;
        if (!known.has(from)) {
          known.add(from);
          void follow(from);
        }
        listener.message(message, from);
      });
    },
  };
}
