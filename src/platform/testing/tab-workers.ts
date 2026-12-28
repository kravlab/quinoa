// The Workers of several tabs for the tests: which of them open files, and one that
// goes away at the worst moment (DICT-2).
import { onTestFinished } from "vitest";
import type { WorkerDictionaryStore } from "../dictionary-store.ts";
import { untilDelivered } from "../worker/tab-life.ts";
import type { LateError } from "../worker/testing/late-error.ts";
import { openWith } from "./dictionary-pools.ts";

/** A channel to the Workers of the running test, closed when it ends. */
function channelTo(name: string): BroadcastChannel {
  const channel = new BroadcastChannel(name);
  onTestFinished(() => channel.close());
  return channel;
}

/**
 * Gives a function that opens a store, and one that tells how many of the Workers
 * behind the stores that it has opened have ever opened a file of the pool.
 */
export function countOwners() {
  const channel = channelTo("telling-files");
  const owners = new Set<string>();
  channel.addEventListener("message", ({ data }: MessageEvent<string>) =>
    owners.add(data),
  );
  const script = new URL("../worker/testing/telling-files.ts", import.meta.url);
  return {
    open: (store: WorkerDictionaryStore, onCrash?: (cause: unknown) => void) =>
      openWith(script, store, onCrash),
    async owners(): Promise<number> {
      await untilDelivered();
      return owners.size;
    },
  };
}

/**
 * Opens the store with a Worker in which an error goes uncaught, outside of every
 * call, each time the returned function is called.
 */
export async function openWithLateErrors(
  store: WorkerDictionaryStore,
  onCrash?: (cause: unknown) => void,
): Promise<(what: LateError) => void> {
  const channel = channelTo("late-errors");
  const script = new URL("../worker/testing/late-errors.ts", import.meta.url);
  await openWith(script, store, onCrash);
  return (what) => channel.postMessage(what);
}

/**
 * Opens the store with a Worker that answers other tabs until `silence` is called.
 * The end of the first call after that is kept back; `keptBack` tells when. `fail`
 * is what `openWithLateErrors` gives.
 */
export async function openSilentOwner(store: WorkerDictionaryStore) {
  const channel = channelTo("silent-owner");
  /** Resolves when the Worker says this. */
  const says = (what: string) =>
    new Promise<void>((resolve) => {
      /** Waits past other messages, and listens no longer once this one came. */
      const listen = ({ data }: MessageEvent<string>) => {
        if (data !== what) return;
        channel.removeEventListener("message", listen);
        resolve();
      };
      channel.addEventListener("message", listen);
    });
  const script = new URL("../worker/testing/silent-owner.ts", import.meta.url);
  await openWith(script, store);
  const errors = channelTo("late-errors");
  return {
    fail: (what: LateError) => errors.postMessage(what),
    async silence() {
      const silent = says("silent");
      channel.postMessage(null);
      await silent;
      return { keptBack: says("kept back") };
    },
  };
}
