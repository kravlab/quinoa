// The AppUpdates of platform on real service workers of the tests in Chrome.
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  describeAppUpdatesContract,
  type AppUpdatesHarness,
} from "../core/app-updates.contract.ts";
import type { AppUpdates } from "../core/app-updates.ts";
import { createAppUpdates } from "./service-worker-updates.ts";

/** The script of the tests that waits for the page as that of the build does. */
const SCRIPT = new URL("./testing/waiting-service-worker.js", import.meta.url)
  .href;

/** Resolves once `worker` has got into one of `states`. */
async function until(
  worker: ServiceWorker,
  ...states: ServiceWorkerState[]
): Promise<void> {
  while (!states.includes(worker.state)) {
    await new Promise((resolve) =>
      worker.addEventListener("statechange", resolve, { once: true }),
    );
  }
}

/** The entry script of the version in use, and one that no cache has any more. */
const ENTRY = new URL("/assets/index-in-use.js", location.href).href;
const GONE = new URL("/assets/index-gone.js", location.href).href;

/** Gives the cache what a service worker of the build has there (BUILD-7). */
async function precache(name: string): Promise<void> {
  const cache = await caches.open(name);
  await cache.put("/index.html?__WB_REVISION__=1", new Response());
  await cache.put(ENTRY, new Response());
}

/** What the tests of this file need besides: a browser without the precache. */
interface Browser extends AppUpdatesHarness {
  /**
   * The same as `openReplacedTab`, but the old version has given the page, whose
   * script starts while the new one still deletes the files of the old.
   */
  openTabDuringTakeover(): Promise<AppUpdates>;
  /** Takes the files of the app away, as a user can. */
  clearCache(): Promise<void>;
}

/** A browser that keeps the versions of one test apart from those of all others. */
function browser(): Browser {
  // The only page in the scope is the script itself, shown as text.
  const scope = `${SCRIPT}?test=${crypto.randomUUID()}`;
  const frames: HTMLIFrameElement[] = [];
  let versions = 0;
  let registration: ServiceWorkerRegistration | null = null;
  /** Loads a new page; gives what its script would find as navigator.serviceWorker. */
  const load = async () => {
    const frame = document.createElement("iframe");
    frame.src = scope;
    const loaded = new Promise((resolve) =>
      frame.addEventListener("load", resolve),
    );
    document.body.append(frame);
    frames.push(frame);
    await loaded;
    return frame.contentWindow!.navigator.serviceWorker;
  };
  /** The cache with the files of the version that is about to be replaced. */
  const old = `${scope}&old`;
  /** Installs the next version, whose URL has these parameters besides. */
  const install = async (params = "") => {
    versions += 1;
    await precache(scope);
    // Another URL is another version of the service worker.
    registration = await navigator.serviceWorker.register(
      `${SCRIPT}?version=${versions}${params}`,
      { scope },
    );
    const { installing } = registration;
    if (!installing) throw new Error("The version is not being installed.");
    // Only a version that has to wait stays in the first of the two.
    await until(installing, versions > 1 ? "installed" : "activated");
    return installing;
  };
  return {
    install: async () => void (await install()),
    async openTabDuringTakeover() {
      await (await caches.open(old)).put(GONE, new Response());
      const container = await load();
      const next = await install(`&replaces=${encodeURIComponent(old)}`);
      // The only news of the takeover in that page, before its script runs.
      const missed = new Promise((resolve) =>
        container.addEventListener("controllerchange", resolve, { once: true }),
      );
      next.postMessage({ type: "SKIP_WAITING" });
      await missed;
      // Else the test would show nothing.
      expect(container.controller?.state).toBe("activating");
      return createAppUpdates(GONE, container);
    },
    openTab: async () => createAppUpdates(ENTRY, await load()),
    openReplacedTab: async () => createAppUpdates(GONE, await load()),
    clearCache: async () => void (await caches.delete(scope)),
    async dispose() {
      for (const frame of frames) frame.remove();
      await caches.delete(scope);
      await caches.delete(old);
      await registration?.unregister();
    },
  };
}

describeAppUpdatesContract("createAppUpdates", browser);

describe("createAppUpdates in the tab of the very first visit", () => {
  // No service worker answers for this page, so the browser tells it of no change of
  // the one that does.
  it("hears of a takeover that another tab asked for", async () => {
    const { install, openTab, dispose } = browser();
    onTestFinished(dispose);
    const first = await openTab();
    const onTakenOver = vi.fn();
    first.onTakenOver(onTakenOver);
    await install();
    const other = await openTab();
    await install();

    await other.activate();

    await vi.waitFor(() => expect(onTakenOver).toHaveBeenCalledTimes(1));
  });
});

describe("createAppUpdates in a page that starts during a takeover", () => {
  it("waits until the files of the old version are gone (BUILD-13)", async () => {
    const { install, openTabDuringTakeover, dispose } = browser();
    onTestFinished(dispose);
    await install();

    const updates = await openTabDuringTakeover();

    expect(await updates.startedReplaced()).toBe(true);
  });
});

describe("createAppUpdates in a page that is of no version in the cache", () => {
  // As after Shift and the reload button: the page is of the version of the server.
  it("does not take it for replaced when no service worker gave it", async () => {
    const { openReplacedTab, dispose } = browser();
    onTestFinished(dispose);
    const cache = crypto.randomUUID();
    await precache(cache);
    onTestFinished(async () => void (await caches.delete(cache)));

    const updates = await openReplacedTab();

    expect(await updates.startedReplaced()).toBe(false);
  });

  // The page would find no file after any reload either.
  it("does not take it for replaced when the cache is empty", async () => {
    const { install, openReplacedTab, clearCache, dispose } = browser();
    onTestFinished(dispose);
    await install();
    await clearCache();

    const updates = await openReplacedTab();

    expect(await updates.startedReplaced()).toBe(false);
  });
});

describe("createAppUpdates in a page whose browser refuses the cache", () => {
  // Vitest fails the run for a rejection that nobody has handled by then.
  it("tells why it does not know the version, however late it is asked", async () => {
    const { install, openReplacedTab, dispose } = browser();
    onTestFinished(dispose);
    await install();
    const cause = new DOMException("refused", "SecurityError");
    const match = vi.spyOn(caches, "match").mockRejectedValue(cause);
    onTestFinished(() => match.mockRestore());

    const updates = await openReplacedTab();
    await new Promise((resolve) => setTimeout(resolve, 100));

    await expect(updates.startedReplaced()).rejects.toBe(cause);
  });
});
