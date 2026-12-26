// The entries of the dictionaries in the stored App settings (STORE-2), as a test
// reads and changes them behind the app.
import { APP_SETTINGS_KEY, type DictionaryEntry } from "../records.ts";
import type { AppHarness } from "./app-harness.ts";

/** The stored entries; undefined while there are no App settings. */
export async function storedEntries({
  storage,
}: AppHarness): Promise<readonly DictionaryEntry[] | undefined> {
  const { appSettings, close } = await storage.open();
  const record = await appSettings.find(APP_SETTINGS_KEY);
  close();
  return record?.content.dictionaries;
}

/** Makes these the only entries of dictionaries in the stored App settings. */
export async function storeEntries(
  { storage }: AppHarness,
  dictionaries: readonly DictionaryEntry[],
): Promise<void> {
  const { appSettings, close } = await storage.open();
  const record = await appSettings.find(APP_SETTINGS_KEY);
  if (!record) throw new Error("There are no App settings yet.");
  await appSettings.put({
    ...record,
    content: { ...record.content, dictionaries },
  });
  close();
}
