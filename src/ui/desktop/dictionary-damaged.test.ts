// The row of a dictionary whose file is damaged (DICT-20, DICT-31, ERR-4).
import { describe, expect, it } from "vitest";
import type { Locator } from "vitest/browser";

import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  rowButton,
  rowNames,
  rowOf,
} from "../shared/testing/dictionary-settings.ts";
import {
  renderDamagedAtStart,
  renderFoundDamaged,
} from "./testing/render-dictionaries.ts";

/** The names of the buttons on a row. */
const buttonsOf = (row: Locator) =>
  row
    .getByRole("button")
    .elements()
    .map((each) => each.getAttribute("aria-label") ?? each.textContent.trim());

describe("a dictionary that a lookup found damaged", () => {
  it("says so on its row, and keeps what it could do (DICT-20)", async () => {
    await renderFoundDamaged("One", "Two");

    const row = rowOf("One");
    await expect
      .element(row.getByText("Damaged, import again", { exact: true }))
      .toBeVisible();
    expect(buttonsOf(row)).toEqual([
      "Move up",
      "Move down",
      "Pick files again",
      "Enabled",
      "Remove",
    ]);
    // No Notice tells it, so the row does.
    expect(row.getByRole("alert").elements()).toHaveLength(1);
    expect(rowOf("Two").getByRole("alert").elements()).toEqual([]);
  });

  it("is replaced in its place by the files picked again (DICT-31)", async () => {
    const harness = await renderFoundDamaged("One", "Two");
    await rowButton("One", "Enabled").click();
    harness.fileAccess.nextPick(dictionaryNamed("again", "One"));

    await rowButton("One", "Pick files again").click();

    await expect
      .element(rowOf("One").getByRole("alert"))
      .not.toBeInTheDocument();
    expect(rowNames()).toEqual(["One", "Two"]);
    await expect
      .element(rowButton("One", "Enabled"))
      .toHaveAttribute("aria-pressed", "false");
  });
});

describe("a dictionary that was damaged at the start", () => {
  it("says so under Unknown dictionary, and can be moved, removed and picked again", async () => {
    await renderDamagedAtStart("One", "Two");

    const row = rowOf("Unknown dictionary");
    await expect
      .element(row.getByText("Damaged, import again", { exact: true }))
      .toBeVisible();
    // No Enabled: it cannot be searched, enabled or not.
    expect(buttonsOf(row)).toEqual([
      "Move up",
      "Move down",
      "Pick files again",
      "Remove",
    ]);
  });
});
