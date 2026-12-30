// AppUpdates of core on the service worker, of which each version of the app has its
// own (BUILD-10 to BUILD-13).
import type { AppUpdates } from "../core/app-updates.ts";
import { createValue } from "../core/observable.ts";

/** The page of the app, as the service worker keeps it, with a revision behind it. */
const START_PAGE = "/index.html";

/**
 * Whether `worker`, which controls the page, is of another version than the page,
 * whose entry script has the URL `entry`. It keeps the files of its own version only,
 * but may still have to delete those of the last one until it is activated. Rejects
 * when the browser refuses the cache, as when the user blocks the data of sites.
 */
async function replaces(
  worker: ServiceWorker,
  entry: string,
): Promise<boolean> {
  if (worker.state === "activating") {
    await new Promise((resolve) =>
      worker.addEventListener("statechange", resolve, { once: true }),
    );
  }
  if (await caches.match(entry)) return false;
  // Without the cache there is no version that a reload could give.
  const page = await caches.match(START_PAGE, { ignoreSearch: true });
  return page !== undefined;
}

/**
 * Listens as long as the page lives, so one is enough for the app. It only looks at
 * what the browser does by itself and never asks it to look for a new version
 * (BUILD-11). It may be created before the service worker is registered. `entry` is
 * the URL of the script that has started the page, which each version has its own of.
 */
export function createAppUpdates(
  entry: string,
  container = navigator.serviceWorker,
): AppUpdates {
  // Read at once: a takeover that comes later is told by its event. No service worker
  // controls a page that was loaded past it, which is of the version of the server.
  const { controller } = container;
  const startedReplaced = controller
    ? replaces(controller, entry)
    : Promise.resolve(false);
  // Whoever asks gets the rejection; until then it is not an unhandled one.
  startedReplaced.catch(() => {});
  const waiting = createValue(false);
  const listeners = new Set<() => void>();
  /** The version whose takeover the listeners were told of last. */
  let newest: ServiceWorker | null = null;
  /** Tells the listeners, once for each version. */
  const takenOver = (worker: ServiceWorker | null) => {
    if (worker === newest) return;
    newest = worker;
    for (const listener of listeners) listener();
  };
  // Comes first, but not to a page that no service worker controls, as that of the
  // very first visit: that one hears of it below.
  container.addEventListener("controllerchange", () =>
    takenOver(container.controller),
  );
  /** Follows the versions that are there beside the first one, and all later ones. */
  const follow = (registration: ServiceWorkerRegistration) => {
    /** Reads anew whether a version waits. */
    const look = () => waiting.set(registration.waiting !== null);
    /**
     * Follows `worker` through its states: each change can start or end the waiting,
     * and its activation is a takeover.
     */
    const watch = (worker: ServiceWorker | null) =>
      worker?.addEventListener("statechange", () => {
        look();
        if (worker.state === "activated") takenOver(worker);
      });
    registration.addEventListener("updatefound", () =>
      watch(registration.installing),
    );
    watch(registration.installing);
    watch(registration.waiting);
    look();
  };
  // Resolves once a first version works, so that one that waits is a new one; never
  // where no service worker is registered, as on a development server.
  void container.ready.then(follow);

  return {
    waiting,
    /** Asks the browser itself: `waiting` may not have been told yet. */
    async activate() {
      const registration = await container.getRegistration();
      const worker = registration?.waiting;
      if (!worker) return;
      await new Promise<void>((resolve) => {
        worker.addEventListener("statechange", () => {
          if (worker.state === "activated") resolve();
        });
        // What the service worker of the build waits for (BUILD-10).
        worker.postMessage({ type: "SKIP_WAITING" });
      });
    },
    onTakenOver: (listener) => void listeners.add(listener),
    startedReplaced: () => startedReplaced,
  };
}
