// Pools of dictionaries for the tests: names of their own, stores one after
// another on the same pool, and what is in it (QA-17).
import { expect, onTestFinished, vi } from "vitest";
import { cdp } from "vitest/browser";
import {
  pickedFiles,
  startImport,
  type TabsHarness,
} from "../../core/dictionaries/dictionary-store-harness.contract.ts";
import type { HunspellPair } from "../../core/dictionaries/dictionary-store.ts";
import { binary } from "../../core/testing/stardict-files.ts";
import { WorkerDictionaryStore } from "../dictionary-store.ts";
import { LocalFile } from "../local-file.ts";
import type { FileFailure } from "../worker/testing/file-failure.ts";
import { temporaryDirectory, writeFile } from "./opfs.ts";
import {
  holdPool,
  locksOf,
  overwrite,
  TERM_PAGE,
  untilFree,
  writeInto,
  type TestPool,
} from "./pool-files.ts";

export { filesOf, NAME_BYTES, overwrite } from "./pool-files.ts";

/** A pool of its own, with the stores that a test opens on it. */
export interface PoolHarness extends TabsHarness {
  readonly pool: TestPool;
  /** What the callback for uncaught errors was given, by every store. */
  readonly uncaught: unknown[];
  /** As that of the contract, but leaves room for `spare` more bytes. */
  fillStorage(spare?: number): Promise<() => Promise<void>>;
  visit(): Promise<WorkerDictionaryStore>;
  beside(): Promise<WorkerDictionaryStore>;
  /** As that of the contract, which overwrites the list of tables by default. */
  damage(id: string, change?: WriteParams): Promise<void>;
  /** Ends every store and resolves once nobody has the pool open. */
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

/** A picked file with this content. */
const pickedFile = (name: string, bytes: Uint8Array) =>
  new LocalFile(new File([new Uint8Array(bytes)], name));

/**
 * Rules that make billions of forms of the Headword "ab", which all are the word
 * itself, so that nobody sees the end of an import with them.
 */
function endlessPair(): HunspellPair {
  const rules = "SFX A 0 0/A .\n".repeat(50_000);
  return {
    aff: pickedFile("en.aff", binary(`SFX A Y 50000\n${rules}`)),
    dic: pickedFile("en.dic", binary("1\nab/A\n")),
  };
}

/** Starts a harness with a new pool, which `dispose` removes. */
export function startPool(): PoolHarness {
  const name = `quinoa-test-${crypto.randomUUID()}`;
  const pool: TestPool = { poolName: name, directory: name };
  const uncaught: unknown[] = [];
  /** Every store that this has not ended yet. */
  const stores: WorkerDictionaryStore[] = [];
  /** Ends every store and waits until the pool is free. */
  const close = async () => {
    for (const store of stores.splice(0)) store.close();
    await untilFree(pool);
  };
  /** Gives a new store on the pool, which is not opened. */
  const beside = async () => {
    const store = new WorkerDictionaryStore({
      ...pool,
      onUncaughtError: (cause) => uncaught.push(cause),
    });
    stores.push(store);
    return store;
  };
  /** The same in place of all others. */
  const visit = async () => {
    await close();
    return beside();
  };
  return {
    pool,
    uncaught,
    close,
    visit,
    beside,
    async leave(store) {
      const before = await locksOf(pool);
      (store as WorkerDictionaryStore).close();
      // The browser frees the locks of the tab a moment later.
      await vi.waitFor(async () => {
        const { held } = await locksOf(pool);
        const freed = before.held.filter((name) => !held.includes(name));
        expect(freed).not.toEqual([]);
      });
    },
    async startEndless(store, signal) {
      const files = await pickedFiles({ pickedFile });
      const hunspell = endlessPair();
      const job = { id: "endless", format: "stardict", files, hunspell };
      return startImport(store, job, signal);
    },
    pickedFile,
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
    async visitAndFailRemovals() {
      const store = await visit();
      const failFiles = await openWithFailingFiles(store);
      return { store, failRemovals: () => failFiles("write") };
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
