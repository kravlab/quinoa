// Pools for the tests that another tab has open already, so that the store under
// test only passes its calls on (DICT-2, QA-2).
import type { WorkerDictionaryStore } from "../dictionary-store.ts";
import {
  openWithFailingFiles,
  startPool,
  type PoolHarness,
} from "./dictionary-pools.ts";
import { overwrite, TERM_PAGE, untilFree } from "./pool-files.ts";

/**
 * As `startPool`, but every store given is that of a second tab. The first one
 * stays open from visit to visit, as a tab does while another one is reloaded, so
 * that a later visit sees what the first tab knows and not what the files say.
 */
export function startProxiedPool(): PoolHarness {
  const harness = startPool();
  /** The store of the first tab while it has the pool open. */
  let owner: WorkerDictionaryStore | null = null;
  /** The store given last. */
  let last: WorkerDictionaryStore | null = null;
  /** Forgets the first tab, as it has ended or crashed. */
  const forget = () => {
    owner = null;
  };
  /** Gives a new store beside the first tab in place of the one before. */
  const next = async () => {
    last?.close();
    last = await harness.beside();
    return last;
  };
  /** Opens the first tab when there is none, so that the new store only passes on. */
  const visit = async () => {
    if (!owner) {
      owner = await harness.visit();
      await owner.open(forget);
    }
    return next();
  };
  /** Forgets the first tab, then damages the files as the harness does. */
  const damage: PoolHarness["damage"] = async (id, change) => {
    forget();
    await harness.damage(id, change);
  };
  return {
    ...harness,
    visit,
    damage,
    async close() {
      forget();
      await harness.close();
    },
    // Nothing can refuse a store while the first tab has the pool. So that tab
    // goes, and somebody else holds the files when the store looks for them.
    async makeUnavailable() {
      owner?.close();
      forget();
      await untilFree(harness.pool);
      return harness.makeUnavailable();
    },
    async damageForSearch(id) {
      await damage(id, overwrite(TERM_PAGE));
      const damaged = await visit();
      await damaged.open();
      return damaged;
    },
    // It is the first tab that crashes, as only that one runs SQLite.
    async visitAndCrash(onCrash) {
      owner = await harness.visit();
      const failFiles = await openWithFailingFiles(owner, forget);
      const store = await next();
      await store.open(onCrash);
      return { store, crash: () => failFiles("trap") };
    },
    // The removals of the second tab are carried out by the first one.
    async visitAndFailRemovals() {
      owner = await harness.visit();
      const failFiles = await openWithFailingFiles(owner);
      const store = await next();
      await store.open();
      return { store, failRemovals: () => failFiles("write") };
    },
  };
}
