// What the tests about managing the imported dictionaries share (DICT-25, DICT-32).
import type { CommandCall } from "../commands.ts";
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

/** The names of the rows in order. */
export const rowNames = ({ dictionaries }: AppHarness) =>
  dictionaries.map(({ name }) => name);

/** The names of the Tabs in order. */
export const tabNames = (harness: AppHarness) =>
  tabsOf(harness).map(({ name }) => name);
