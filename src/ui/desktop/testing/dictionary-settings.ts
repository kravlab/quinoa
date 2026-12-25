// How the tests of the desktop UI open the dictionary settings, and find them and
// what is in them.
import { expect } from "vitest";
import { page } from "vitest/browser";

import type { AppHarness } from "../../../core/testing/app-harness.ts";

/** The open dictionary settings. */
export const settings = page.getByRole("region", { name: "Dictionaries" });

/** Opens the dictionary settings, as the app menu of a later ticket will. */
export async function openSettings({ app }: AppHarness): Promise<void> {
  app.commands.run({ id: "dict.open-settings" });
  await expect.element(settings).toBeVisible();
}

/** The list of the dictionaries; there is none while it would be empty. */
export const dictionaryList = settings.getByRole("list");

/** What the rows of the list say, in their order. */
export const rowTexts = () =>
  dictionaryList
    .getByRole("listitem")
    .elements()
    .map((each) => each.textContent.trim());

/** The row of the dictionary with exactly this name. */
export const rowOf = (name: string) =>
  dictionaryList.getByRole("group", { name, exact: true });

/** How full the progress bar on the row of a dictionary is, from 0 to 1. */
export function progressOf(name: string): number {
  const bar = rowOf(name).getByRole("progressbar", { name: "Import progress" });
  return (bar.element() as HTMLProgressElement).position;
}

/** The button with exactly this name on the row of a dictionary. */
export const rowButton = (dictionary: string, name: string) =>
  rowOf(dictionary).getByRole("button", { name, exact: true });

/** The button that imports dictionaries. */
export const addButton = settings.getByRole("button", {
  name: "Add dictionaries",
  exact: true,
});
