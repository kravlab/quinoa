// What the tests about managing the imported dictionaries share (DICT-25, DICT-32).
import type { CommandCall } from "../commands.ts";
import type { PickedFile } from "../file-access.ts";
import { settled, type AppHarness } from "./app-harness.ts";
import { tabsOf, withWords } from "./clicked-word.ts";
import { dictionaryNamed } from "./picked-dictionaries.ts";

/** The app of `withWords` with dictionaries of these names, and their ids. */
export async function withDictionaries(...names: string[]) {
  const harness = await withWords();
  for (const name of names) {
    await harness.importDictionaries(...dictionaryNamed(name, name));
  }
  return { harness, ids: harness.dictionaries.map(({ id }) => id) };
}

/** Imports a dictionary of this name, which is its base name too. */
export const importNamed = (tab: AppHarness, name: string) =>
  tab.importDictionaries(...dictionaryNamed(name, name));

/** A later visit of the same user, with the same video open. */
export const nextVisit = ({
  storage,
  dictionaryStore,
  idGenerator,
}: AppHarness): Promise<AppHarness> =>
  withWords({ storage, dictionaryStore, idGenerator });

/** Runs a command and waits until nothing goes on but what the test holds up. */
export async function runSettled(
  { app }: AppHarness,
  call: CommandCall,
): Promise<void> {
  app.commands.run(call);
  await settled();
}

/** Runs the command of a row, picking `files`, and lets it go as far as it can. */
export async function pickAgain(
  harness: AppHarness,
  dictionary: string,
  files: readonly PickedFile[],
): Promise<void> {
  const { dialogsShown } = harness.fileAccess;
  harness.fileAccess.nextPick(files);
  harness.app.commands.run({ id: "dict.pick-again", args: { dictionary } });
  // At once: a browser shows a dialog only during a user gesture.
  if (harness.fileAccess.dialogsShown !== dialogsShown + 1) {
    throw new Error("The command has not shown the dialog at once.");
  }
  await settled();
}

/** The names of the rows in order. */
export const rowNames = ({ dictionaries }: AppHarness) =>
  dictionaries.map(({ name }) => name);

/** The names of the Tabs in order. */
export const tabNames = (harness: AppHarness) =>
  tabsOf(harness).map(({ name }) => name);
