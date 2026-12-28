// Which of the Workers of several tabs owns the pool (DICT-2).
import type { Announcement, TabNames } from "./pool-tabs.ts";
import { forever } from "./tab-life.ts";

/**
 * Resolves with the id of the Worker that owns the pool, or with null when this
 * one does, from now on until its end. While another one is about to open the pool
 * or to end, this waits for what comes of it.
 */
export function electOwner({
  ownerLock,
  everyone,
}: TabNames): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const withdrawal = new AbortController();
    const channel = new BroadcastChannel(everyone);
    /** Whichever comes first decides, in the task in which it comes. */
    let isDecided = false;
    /** Ends the election and its listening, so that nothing changes the result. */
    const decide = (owner: string | null) => {
      isDecided = true;
      channel.close();
      resolve(owner);
    };
    channel.addEventListener(
      "message",
      ({ data }: MessageEvent<Announcement>) => {
        if (data.type !== "owner" || isDecided) return;
        decide(data.id);
        withdrawal.abort();
      },
    );
    navigator.locks
      .request(ownerLock, { signal: withdrawal.signal }, () => {
        // Granted when it was too late to withdraw, so it goes to the next one.
        if (isDecided) return undefined;
        decide(null);
        return forever();
      })
      .catch((cause) => {
        if (!withdrawal.signal.aborted) reject(cause);
      });
    // Whoever is about to own the pool announces it to those who listen by then.
    channel.postMessage({ type: "who" } satisfies Announcement);
  });
}
