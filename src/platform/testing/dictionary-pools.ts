// Pools of dictionaries for the tests: names of their own, stores one after
// another on the same pool, and what is in it (QA-17).
import { expect, onTestFinished, vi } from "vitest";
import { cdp } from "vitest/browser";
import type { DictionaryStoreHarness } from "../../core/dictionaries/dictionary-store.contract.ts";
import { WorkerDictionaryStore } from "../dictionary-store.ts";
import { LocalFile } from "../local-file.ts";
import { temporaryDirectory, writeFile } from "./opfs.ts";

/** Where a pool of a test is. */
export interface TestPool {
  readonly poolName: string;
  /** The name of its directory, which has no other one around it. */
  readonly directory: string;
}

/** The first answer of a Worker to `message`; rejects when the Worker fails. */
function ask(worker: Worker, message: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    worker.addEventListener("message", ({ data }) => resolve(data), {
      once: true,
    });
    worker.addEventListener("error", (event) => reject(event.error ?? event), {
      once: true,
    });
    worker.postMessage(message);
  });
}

/**
 * Holds every file of the pool, as another tab does, once nobody else has them,
 * until the returned function is called.
 */
async function holdPool({ directory }: TestPool): Promise<() => Promise<void>> {
  const holder = new Worker(
    new URL("../worker/testing/hold-files.ts", import.meta.url),
    { type: "module" },
  );
  await ask(holder, directory);
  return async () => {
    await ask(holder, null);
    holder.terminate();
  };
}

/** Resolves once nobody has the pool open; a store that was closed frees it late. */
async function untilFree(pool: TestPool): Promise<void> {
  const release = await holdPool(pool);
  await release();
}

/** What a file of a pool starts with: its name in the pool. */
export const NAME_BYTES = 4096;

/**
 * The files in use in a pool that nobody has open. The pool keeps others without
 * a name for later dictionaries.
 */
export async function filesOf({
  directory,
}: TestPool): Promise<FileSystemFileHandle[]> {
  const root = await navigator.storage.getDirectory();
  const pool = await root.getDirectoryHandle(directory);
  const files = await pool.getDirectoryHandle(".opaque");
  const used = [];
  for await (const handle of files.values()) {
    if (!(handle instanceof FileSystemFileHandle)) continue;
    const start = (await handle.getFile()).slice(0, 1);
    const [first] = new Uint8Array(await start.arrayBuffer());
    // Zeros stand for no name.
    if (first) used.push(handle);
  }
  return used;
}

/** A pool of its own, with the stores that a test opens on it. */
export interface PoolHarness extends DictionaryStoreHarness {
  readonly pool: TestPool;
  /** What the callback for uncaught errors was given, by every store. */
  readonly uncaught: unknown[];
  /** As that of the contract, but leaves room for `spare` more bytes. */
  fillStorage(spare?: number): Promise<() => Promise<void>>;
  visit(): Promise<WorkerDictionaryStore>;
  /** Ends the last store and resolves once nobody has the pool open. */
  close(): Promise<void>;
}

/** Sets how many bytes the origin may keep, or gives it back its own quota. */
async function setQuota(quotaSize?: number): Promise<void> {
  // Vitest types it only beside Node's types, which the page must not see.
  const session = cdp() as {
    send(method: string, params: object): Promise<unknown>;
  };
  const { origin } = location;
  await session.send("Storage.overrideQuotaForOrigin", { origin, quotaSize });
}

/** Starts a harness with a new pool, which `dispose` removes. */
export function startPool(): PoolHarness {
  const name = `quinoa-test-${crypto.randomUUID()}`;
  const pool: TestPool = { poolName: name, directory: name };
  const uncaught: unknown[] = [];
  let store: WorkerDictionaryStore | null = null;
  /** Ends the last store and waits until the pool is free. */
  const close = async () => {
    store?.close();
    await untilFree(pool);
  };
  return {
    pool,
    uncaught,
    close,
    async visit() {
      await close();
      store = new WorkerDictionaryStore({
        ...pool,
        onUncaughtError: (cause) => uncaught.push(cause),
      });
      return store;
    },
    pickedFile: (fileName, bytes) =>
      new LocalFile(new File([new Uint8Array(bytes)], fileName)),
    async unreadableFile(fileName) {
      const directory = await temporaryDirectory();
      const handle = await writeFile(directory, fileName, "xyz");
      const picked = new LocalFile(await handle.getFile());
      await directory.removeEntry(fileName);
      return picked;
    },
    async fillStorage(spare = 0) {
      // In case the test fails before it makes room itself.
      onTestFinished(() => setQuota());
      const { usage } = await navigator.storage.estimate();
      await setQuota(usage! + spare);
      return () => setQuota();
    },
    makeUnavailable: () => holdPool(pool),
    async dispose() {
      await close();
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(name, { recursive: true }).catch((cause) => {
        // A test that opened no store has no pool.
        if (cause.name !== "NotFoundError") throw cause;
      });
    },
  };
}

/** As `startPool`, for a test outside the contract: disposed of when it ends. */
export function usePool(): PoolHarness {
  const harness = startPool();
  onTestFinished(() => harness.dispose());
  return harness;
}

/** Opens the store with the script at `url` in place of that of its Worker. */
export function openWith(url: string | URL, store: WorkerDictionaryStore) {
  const BrowserWorker = Worker;
  vi.stubGlobal(
    "Worker",
    class extends BrowserWorker {
      constructor(_: string | URL, options?: WorkerOptions) {
        super(url, options);
      }
    },
  );
  try {
    return store.open();
  } finally {
    vi.unstubAllGlobals();
  }
}

/** Expects that no store reported an uncaught error. */
export function expectNothingUncaught({ uncaught }: PoolHarness): void {
  expect(uncaught).toEqual([]);
}
