// The files of a pool of dictionaries for the tests: who has them open, and what
// is in them.
import { tabNames } from "../worker/pool-tabs.ts";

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
export async function holdPool({
  directory,
}: TestPool): Promise<() => Promise<void>> {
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

/** The locks for a pool, by their names: those held and those waited for (DICT-2). */
export async function locksOf({ poolName }: TestPool) {
  const { held, pending } = await navigator.locks.query();
  /** Keeps the locks of this pool, as the origin has those of other tests too. */
  const namesOf = (locks: readonly LockInfo[] = []) =>
    locks
      .map(({ name = "" }) => name)
      .filter((name) => name.startsWith(`${poolName}:`));
  return { held: namesOf(held), pending: namesOf(pending) };
}

/** Resolves once nobody has the pool open; a store that was closed frees it late. */
export async function untilFree(pool: TestPool): Promise<void> {
  await navigator.locks.request(tabNames(pool.poolName).ownerLock, () => {});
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
export const TERM_PAGE = 3 * 8192;

/** Writes to the file of the dictionary with this id, which nobody has open. */
export async function writeInto(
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
