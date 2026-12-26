// Pools of dictionaries for the tests: names of their own, stores one after
// another on the same pool, and what is in it (QA-17).
import { expect, onTestFinished, vi } from "vitest";
import { cdp } from "vitest/browser";
import type { DictionaryStoreHarness } from "../../core/dictionaries/dictionary-store.contract.ts";
import { WorkerDictionaryStore } from "../dictionary-store.ts";
import { LocalFile } from "../local-file.ts";
import type { FileFailure } from "../worker/testing/file-failure.ts";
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

/** A write of bytes that mean nothing, this far into a file of SQLite. */
export const overwrite = (at: number): WriteParams => ({
  type: "write",
  position: NAME_BYTES + at,
  data: new Uint8Array(64).fill(0xff),
});

/**
 * Where the root page of `term` is in a file of SQLite: the fourth page, after the
 * list of tables, `meta` and `article`, of 8 KiB each. Only a search reads it.
 */
const TERM_PAGE = 3 * 8192;

/** Writes to the file of the dictionary with this id, which nobody has open. */
async function writeInto(
  pool: TestPool,
  id: string,
  change: WriteParams,
): Promise<void> {
  for (const handle of await filesOf(pool)) {
    const name = await (await handle.getFile()).slice(0, NAME_BYTES).text();
    if (!name.startsWith(`/${id}.`)) continue;
    const writable = await handle.createWritable({ keepExistingData: true });
    await writable.write(change);
    await writable.close();
    return;
  }
  throw new Error(`The pool has no file of "${id}".`);
}

/** A pool of its own, with the stores that a test opens on it. */
export interface PoolHarness extends DictionaryStoreHarness {
  readonly pool: TestPool;
  /** What the callback for uncaught errors was given, by every store. */
  readonly uncaught: unknown[];
  /** As that of the contract, but leaves room for `spare` more bytes. */
  fillStorage(spare?: number): Promise<() => Promise<void>>;
  visit(): Promise<WorkerDictionaryStore>;
  /** As that of the contract, which overwrites the list of tables by default. */
  damage(id: string, change?: WriteParams): Promise<void>;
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
  /** Gives a new store on the pool, which is not opened, in place of the last. */
  const visit = async () => {
    await close();
    store = new WorkerDictionaryStore({
      ...pool,
      onUncaughtError: (cause) => uncaught.push(cause),
    });
    return store;
  };
  return {
    pool,
    uncaught,
    close,
    visit,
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
    async damage(id, change = overwrite(100)) {
      await close();
      await writeInto(pool, id, change);
    },
    async damageForSearch(id) {
      await close();
      await writeInto(pool, id, overwrite(TERM_PAGE));
      const damaged = await visit();
      await damaged.open();
      return damaged;
    },
    async visitAndCrash(onCrash) {
      const crashing = await visit();
      const failFiles = await openWithFailingFiles(crashing, onCrash);
      return { store: crashing, crash: () => failFiles("trap") };
    },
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

/** The URL of a module with this code. */
export function moduleWith(code: string): string {
  const url = URL.createObjectURL(
    new Blob([code], { type: "text/javascript" }),
  );
  onTestFinished(() => URL.revokeObjectURL(url));
  return url;
}

/** Opens the store with the script at `url` in place of that of its Worker. */
export function openWith(
  url: string | URL,
  store: WorkerDictionaryStore,
  onCrash?: (cause: unknown) => void,
) {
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
    return store.open(onCrash);
  } finally {
    vi.unstubAllGlobals();
  }
}

/**
 * Opens the store with a Worker whose files work until the returned function is
 * called, which says how they fail then.
 */
export async function openWithFailingFiles(
  store: WorkerDictionaryStore,
  onCrash?: (cause: unknown) => void,
): Promise<(how: FileFailure) => Promise<void>> {
  const channel = new BroadcastChannel("failing-files");
  onTestFinished(() => channel.close());
  const url = new URL("../worker/testing/failing-files.ts", import.meta.url);
  await openWith(url, store, onCrash);
  return (how) =>
    new Promise((resolve) => {
      channel.addEventListener("message", () => resolve(), { once: true });
      channel.postMessage(how);
    });
}

/** Expects that no store reported an uncaught error. */
export function expectNothingUncaught({ uncaught }: PoolHarness): void {
  expect(uncaught).toEqual([]);
}
