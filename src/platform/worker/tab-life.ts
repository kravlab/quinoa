// How one tab knows that another one is gone (DICT-2, ARCH-25): a tab that closes
// tells nobody, but the browser frees the Web Locks of its page and its Worker.

/** A promise that never settles: a lock with it is held until its page or Worker ends. */
export const forever = () => new Promise<never>(() => {});

/**
 * Holds this lock until this page or Worker ends, if nobody else holds it; resolves
 * with whether it does.
 */
export function holdIfFree(name: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    navigator.locks
      .request(name, { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock ? forever() : undefined;
      })
      .catch(reject);
  });
}

/** Resolves once nobody holds this lock. */
export async function untilFreed(name: string): Promise<void> {
  await navigator.locks.request(name, () => {});
}

/**
 * Resolves once this page or Worker has handled every message that others had sent
 * over a BroadcastChannel by now. A lock can be granted before the last messages of its
 * holder arrive, but a message cannot overtake them.
 */
export function untilDelivered(): Promise<void> {
  const name = crypto.randomUUID();
  const sender = new BroadcastChannel(name);
  const receiver = new BroadcastChannel(name);
  return new Promise((resolve) => {
    receiver.addEventListener("message", () => {
      sender.close();
      receiver.close();
      resolve();
    });
    sender.postMessage(null);
  });
}
