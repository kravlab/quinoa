// How each API of ERR-19 is detected in a browser. Detection asks for the
// feature itself and never reads the User-Agent (ERR-13).
import type { ApiDetector, RequiredApi } from "../core/start-check.ts";

/** Answers whether this browser has one API; it may throw where it has not. */
type Detection = () => boolean | Promise<boolean>;

/**
 * Asks a Worker whether it has createSyncAccessHandle, which the page cannot
 * see. A Worker that cannot run counts as a no, and none is left running.
 * Without Worker the constructor throws, which rejects the promise.
 */
function probeSyncAccessHandle(): Promise<boolean> {
  return new Promise((resolve) => {
    // Written out in one expression so that Vite finds and bundles the entry.
    const worker = new Worker(
      new URL("./worker/sync-access-probe.ts", import.meta.url),
      { type: "module" },
    );
    /** Every outcome goes through here, so that none leaves the Worker alive. */
    const answer = (available: boolean) => {
      worker.terminate();
      resolve(available);
    };
    worker.addEventListener("message", ({ data }) => answer(data === true));
    worker.addEventListener("error", () => answer(false));
    worker.addEventListener("messageerror", () => answer(false));
  });
}

/**
 * One expression per required API. An API is accepted only where every member
 * ERR-19 names is there to be called.
 */
const DETECTIONS: Record<RequiredApi, Detection> = {
  "web-assembly": () => typeof WebAssembly === "object",
  worker: () => typeof Worker === "function",
  "opfs-sync-access": async () =>
    typeof navigator.storage?.getDirectory === "function" &&
    (await probeSyncAccessHandle()),
  "web-locks": () => typeof navigator.locks?.request === "function",
  "broadcast-channel": () => typeof BroadcastChannel === "function",
  "indexed-db": () => typeof indexedDB?.open === "function",
  "crypto-digest": () => typeof crypto.subtle?.digest === "function",
  "crypto-random-uuid": () => typeof crypto.randomUUID === "function",
  "storage-estimate": () => typeof navigator.storage?.estimate === "function",
  "storage-persist": () => typeof navigator.storage?.persist === "function",
  // The constructor throws on a label it does not know.
  "legacy-text-decoder": () =>
    new TextDecoder("windows-1251").encoding === "windows-1251",
  "service-worker": () =>
    typeof navigator.serviceWorker?.register === "function",
};

/** The detector of the running browser, for the composition root. */
export function createApiDetector(): ApiDetector {
  return {
    async isAvailable(api) {
      // A browser without the parent object throws instead of answering.
      try {
        return await DETECTIONS[api]();
      } catch {
        return false;
      }
    },
  };
}
