// The row of a dictionary that was imported without word forms (DICT-24, ERR-4,
// ERR-20).
import { describe, expect, it } from "vitest";

import { settled } from "../../core/testing/app-harness.ts";
import { clickWord } from "../../core/testing/clicked-word.ts";
import { damagedPair } from "../../core/testing/hunspell-picks.ts";
import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  openSettings,
  rowButton,
  rowOf,
} from "../shared/testing/dictionary-settings.ts";
import { renderDictionaries } from "./testing/render-dictionaries.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

/** The files of "One" with a Hunspell pair whose .aff is damaged. */
const WITHOUT_FORMS = [...dictionaryNamed("one", "One"), ...damagedPair()];

/** What the row of the dictionary `name` says of its missing word forms. */
const noteOn = (name: string) =>
  rowOf(name).getByText("Imported without word forms", { exact: true });

/** The open settings with "One", imported without word forms. */
async function renderWithoutForms() {
  const harness = await renderDictionaries();
  await harness.importDictionaries(...WITHOUT_FORMS);
  await expect.element(rowOf("One")).toBeVisible();
  return harness;
}

describe("the row of a dictionary that was imported without word forms", () => {
  it("says so, with a warning sign and no action for it (ERR-4, ERR-20)", async () => {
    await renderWithoutForms();

    await expect.element(noteOn("One")).toBeVisible();
    const row = rowOf("One");
    expect(row.element().querySelector("svg")).not.toBeNull();
    const buttons = row.getByRole("button").elements();
    expect(
      buttons.map(
        (each) => each.getAttribute("aria-label") ?? each.textContent.trim(),
      ),
    ).toEqual(["Move up", "Move down", "Enabled", "Remove"]);
    // The Notice has told it already: the row is no alert of its own.
    expect(row.element().querySelector('[role="alert"]')).toBeNull();
  });

  it("still says so once the dictionary is disabled (ERR-4)", async () => {
    await renderWithoutForms();
    const enabled = rowButton("One", "Enabled");

    await enabled.click();

    await expect.element(enabled).toHaveAttribute("aria-pressed", "false");
    await expect.element(noteOn("One")).toBeVisible();
  });

  it("is the only row that says so", async () => {
    const harness = await renderWithoutForms();

    await harness.importDictionaries(...dictionaryNamed("two", "Two"));

    await expect.element(rowOf("Two")).toBeVisible();
    await expect.element(noteOn("One")).toBeVisible();
    expect(noteOn("Two").elements()).toEqual([]);
  });

  it("says so besides that it is damaged (DICT-20)", async () => {
    const harness = await renderWithCues();
    await harness.importDictionaries(...WITHOUT_FORMS);
    harness.dictionaryStore.damage(harness.dictionaries[0]!.id);
    clickWord(harness, "panic");
    await settled();
    harness.app.commands.run({ id: "pop.close" });

    await openSettings(harness);

    await expect
      .element(rowOf("One").getByText("Damaged, import again", { exact: true }))
      .toBeVisible();
    await expect.element(noteOn("One")).toBeVisible();
  });
});
