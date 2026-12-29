// The entries of the stored Dictionary list (STORE-21), as a test reads and changes
// them behind the app.
import { DICTIONARY_LIST_KEY, type DictionaryListEntry } from "../records.ts";
import type { AppHarness } from "./app-harness.ts";

/** An entry as the tests write it: `damaged` only stands there when it is true. */
type Entry = Omit<DictionaryListEntry, "damaged"> & {
  readonly damaged?: true;
};

/** The stored entries; undefined while there is no Dictionary list. */
export async function storedEntries({
  storage,
}: AppHarness): Promise<readonly Entry[] | undefined> {
  const { dictionaryList, close } = await storage.open();
  const record = await dictionaryList.find(DICTIONARY_LIST_KEY);
  close();
  return record?.content.dictionaries.map(({ damaged, ...entry }) =>
    damaged ? { ...entry, damaged } : entry,
  );
}

/** Makes these the only entries of the stored Dictionary list. */
export async function storeEntries(
  { storage }: AppHarness,
  entries: readonly Entry[],
): Promise<void> {
  const { dictionaryList, close } = await storage.open();
  await dictionaryList.update(DICTIONARY_LIST_KEY, (record) => {
    if (!record) throw new Error("There is no Dictionary list yet.");
    const dictionaries = entries.map((entry) => ({ damaged: false, ...entry }));
    return { ...record, content: { dictionaries } };
  });
  close();
}
