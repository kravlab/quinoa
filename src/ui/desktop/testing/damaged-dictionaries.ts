// How the tests of the desktop UI get to dictionaries whose files are damaged
// (DICT-20).
import { page } from "vitest/browser";

import { settled, type AppHarness } from "../../../core/testing/app-harness.ts";
import { clickWord } from "../../../core/testing/clicked-word.ts";
import { withDictionaries } from "../../../core/testing/managed-dictionaries.ts";
import { dictionaryNamed } from "../../../core/testing/picked-dictionaries.ts";
import { openSettings } from "./dictionary-settings.ts";
import { renderDesktop } from "./render-desktop.ts";
import { renderWithCues } from "./translation-pop-up.ts";

/**
 * The open settings with dictionaries of these names, the first of which a lookup
 * has found damaged.
 */
export async function renderFoundDamaged(
  ...names: string[]
): Promise<AppHarness> {
  const harness = await renderWithCues();
  for (const name of names) {
    await harness.importDictionaries(...dictionaryNamed(name, name));
  }
  harness.dictionaryStore.damage(harness.dictionaries[0]!.id);
  clickWord(harness, "panic");
  await settled();
  harness.app.commands.run({ id: "pop.close" });
  await openSettings(harness);
  return harness;
}

/**
 * The open settings of a visit with dictionaries of these names, the first of which
 * was damaged when it began.
 */
export async function renderDamagedAtStart(
  ...names: string[]
): Promise<AppHarness> {
  await page.viewport(800, 450);
  const { harness: before, ids } = await withDictionaries(...names);
  const { storage, dictionaryStore, idGenerator } = before;
  dictionaryStore.damage(ids[0]!);
  const harness = await renderDesktop({
    storage,
    dictionaryStore,
    idGenerator,
  });
  await openSettings(harness);
  return harness;
}
