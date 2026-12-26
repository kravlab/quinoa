// How the tests of the UI get to dictionaries whose files are damaged (DICT-20).
import { settled, type AppHarness } from "../../../core/testing/app-harness.ts";
import { clickWord } from "../../../core/testing/clicked-word.ts";
import { withDictionaries } from "../../../core/testing/managed-dictionaries.ts";
import { dictionaryNamed } from "../../../core/testing/picked-dictionaries.ts";
import { openSettings } from "./dictionary-settings.ts";

/**
 * Imports dictionaries of these names, has a lookup find the first one damaged,
 * and opens the settings. Track 1 has to show "panic".
 */
export async function openWithFoundDamaged(
  harness: AppHarness,
  ...names: string[]
): Promise<void> {
  for (const name of names) {
    await harness.importDictionaries(...dictionaryNamed(name, name));
  }
  harness.dictionaryStore.damage(harness.dictionaries[0]!.id);
  clickWord(harness, "panic");
  await settled();
  harness.app.commands.run({ id: "pop.close" });
  await openSettings(harness);
}

/**
 * What the app is wired to in a visit with dictionaries of these names, the first
 * of which was damaged when it began.
 */
export async function damagedAtStart(...names: string[]) {
  const { harness, ids } = await withDictionaries(...names);
  const { storage, dictionaryStore, idGenerator } = harness;
  dictionaryStore.damage(ids[0]!);
  return { storage, dictionaryStore, idGenerator };
}
