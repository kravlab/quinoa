// What a user does to the row of a dictionary, for the tests about several tabs.
import { settled, type AppHarness } from "./app-harness.ts";
import { clickWord } from "./clicked-word.ts";
import { runSettled } from "./managed-dictionaries.ts";

/** Enables or disables a dictionary as its row does. */
export const setEnabled = (
  tab: AppHarness,
  dictionary: string,
  enabled: boolean,
): Promise<void> =>
  runSettled(tab, { id: "dict.set-enabled", args: { dictionary, enabled } });

/** Moves a dictionary to a place among the others as its row does. */
export const move = (
  tab: AppHarness,
  dictionary: string,
  place: number,
): Promise<void> =>
  runSettled(tab, { id: "dict.move", args: { dictionary, place } });

/** Removes a dictionary as its row does. */
export const remove = (tab: AppHarness, dictionary: string): Promise<void> =>
  runSettled(tab, { id: "dict.remove", args: { dictionary } });

/** Cancels an import as its row does. */
export const cancelImport = (
  tab: AppHarness,
  dictionary: string,
): Promise<void> =>
  runSettled(tab, { id: "dict.cancel-import", args: { dictionary } });

/** Clicks a Word, which every enabled dictionary is searched for. */
export async function lookUp(tab: AppHarness): Promise<void> {
  clickWord(tab, "panic");
  await settled();
}
