// What the tests about several tabs of one user share (DICT-2, STORE-22, STORE-23).
import type { DictionaryRow } from "../dictionaries/dictionary-list.ts";
import { untilAborted } from "../until-aborted.ts";
import { AppHarness } from "./app-harness.ts";
import { withWords } from "./clicked-word.ts";
import { hold } from "./fake-app-storage.ts";
import { FakeDictionaryPool } from "./fake-dictionary-pool.ts";
import { FakeDictionaryStore } from "./fake-dictionary-store.ts";
import { FakeOtherTabs } from "./fake-other-tabs.ts";
import { dictionaryNamed } from "./picked-dictionaries.ts";

/** What one more tab shares with the one that is given, or a later visit. */
const sharedWith = (
  { storage, clock, idGenerator, otherTabs }: AppHarness,
  pool: FakeDictionaryPool,
) => ({
  storage,
  clock,
  idGenerator,
  dictionaryStore: new FakeDictionaryStore(pool),
  otherTabs: new FakeOtherTabs(otherTabs.tabs),
});

/** One more tab of the user whose tab is given, or a later visit. */
export const openTab = (
  tab: AppHarness,
  pool: FakeDictionaryPool,
): Promise<AppHarness> => withWords(sharedWith(tab, pool));

/** The same without a video, given while it still starts. */
export const startTab = (
  tab: AppHarness,
  pool: FakeDictionaryPool,
): AppHarness => new AppHarness(sharedWith(tab, pool));

/**
 * Two open tabs with the video of `withWords`, and the pool that they share. The
 * first one has imported dictionaries of these names, which both list.
 */
export async function inTwoTabs(...names: string[]) {
  const pool = new FakeDictionaryPool();
  const first = await withWords({
    dictionaryStore: new FakeDictionaryStore(pool),
  });
  for (const name of names) {
    await first.importDictionaries(...dictionaryNamed(name, name));
  }
  const second = await openTab(first, pool);
  const ids = first.dictionaries.map(({ id }) => id);
  return { pool, first, second, ids };
}

/** Holds every later removal of a file by this tab until the function is called. */
export function holdRemovals({ dictionaryStore }: AppHarness): () => void {
  const { held, letGo } = hold();
  const removeFile = dictionaryStore.remove.bind(dictionaryStore);
  dictionaryStore.remove = async (id) => {
    await held;
    return removeFile(id);
  };
  return letGo;
}

/** Closes a tab, which the others notice. */
export function closeTab({ otherTabs, dictionaryStore }: AppHarness): void {
  otherTabs.close();
  dictionaryStore.close();
}

/** Has this tab hear nothing of the end of a later import, as when it closes before. */
export function loseEndsOfImports({ dictionaryStore }: AppHarness): void {
  const importFile = dictionaryStore.import.bind(dictionaryStore);
  dictionaryStore.import = async (job, options) => {
    await importFile(job, options);
    return new Promise(() => {});
  };
}

/**
 * Has the pool hold each later import of this tab without a word of it until it is
 * cancelled, and then let go of it only once the function is called.
 */
export function holdBetweenCommitAndCancellation({
  dictionaryStore,
}: AppHarness): () => void {
  const { held, letGo } = hold();
  const importFile = dictionaryStore.import.bind(dictionaryStore);
  dictionaryStore.import = async (job, options) => {
    await importFile(job, options);
    const { signal } = options;
    await untilAborted(new Promise(() => {}), signal).catch(() => held);
    await dictionaryStore.remove(job.id);
    throw signal.reason;
  };
  return letGo;
}

/**
 * Makes the next answer about the pool that this tab gets the one of now, but given
 * only once the function is called.
 */
export async function holdOldAnswer({ dictionaryStore }: AppHarness) {
  const old = await dictionaryStore.list();
  const { held, letGo } = hold();
  const list = dictionaryStore.list.bind(dictionaryStore);
  dictionaryStore.list = async () => {
    dictionaryStore.list = list;
    await held;
    return old;
  };
  return letGo;
}

/** Every list that the tab shows from now on, the one of now first. */
export function listsOf(tab: AppHarness): (readonly DictionaryRow[])[] {
  const lists: (readonly DictionaryRow[])[] = [];
  tab.app.dictionaries.list.subscribe((list) => lists.push(list));
  return lists;
}
