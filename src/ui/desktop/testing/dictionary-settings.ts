// How the tests of the desktop UI open the dictionary settings, and find them and
// what is in them.
import { expect } from "vitest";
import { page } from "vitest/browser";

import type { AppHarness } from "../../../core/testing/app-harness.ts";
import { dictionaryNamed } from "../../../core/testing/picked-dictionaries.ts";
import { renderDesktop } from "./render-desktop.ts";

/** The open dictionary settings. */
export const settings = page.getByRole("region", { name: "Dictionaries" });

/** Opens the dictionary settings, as the app menu of a later ticket will. */
export async function openSettings({ app }: AppHarness): Promise<void> {
  app.commands.run({ id: "dict.open-settings" });
  await expect.element(settings).toBeVisible();
}

/** The open settings with imported dictionaries of these names, in this order. */
export async function renderDictionaries(
  ...names: string[]
): Promise<AppHarness> {
  await page.viewport(800, 450);
  const harness = await renderDesktop();
  await openSettings(harness);
  for (const name of names) {
    await harness.importDictionaries(...dictionaryNamed(name, name));
  }
  await expect
    .poll(() => dictionaryList.getByRole("group").elements().length)
    .toBe(names.length);
  return harness;
}

/** The list of the dictionaries; there is none while it would be empty. */
export const dictionaryList = settings.getByRole("list");

/** The accessible names of the rows of the list, in their order. */
export const rowNames = () =>
  dictionaryList
    .getByRole("group")
    .elements()
    .map((each) => {
      const label = each.getAttribute("aria-labelledby")!;
      return document.getElementById(label)?.textContent.trim();
    });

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
