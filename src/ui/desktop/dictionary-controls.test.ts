// What the row of an imported dictionary lets the user do besides removing it:
// enable it, disable it and move it (DICT-25).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { settled } from "../../core/testing/app-harness.ts";
import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import { rowButton, rowNames } from "../shared/testing/dictionary-settings.ts";
import { button, outlineOf } from "../shared/testing/locators.ts";
import { renderDictionaries } from "./testing/render-dictionaries.ts";

describe("Enabled on the row of a dictionary", () => {
  it("is pressed while the dictionary is enabled, and changes that (DICT-25)", async () => {
    const harness = await renderDictionaries("One", "Two");
    /** Which rows are enabled, in their order. */
    const isEnabled = () =>
      harness.dictionaries.map((row) => "enabled" in row && row.enabled);
    const enabled = rowButton("Two", "Enabled");
    await expect.element(enabled).toHaveAttribute("aria-pressed", "true");

    await enabled.click();

    await expect.element(enabled).toHaveAttribute("aria-pressed", "false");
    expect(isEnabled()).toEqual([true, false]);

    await enabled.click();

    await expect.element(enabled).toHaveAttribute("aria-pressed", "true");
    expect(isEnabled()).toEqual([true, true]);
  });

  it("shows its state by its icon too, not by colour alone", async () => {
    await renderDictionaries("One");
    const pressed = outlineOf("Enabled");
    expect(pressed).toBeTruthy();

    await button("Enabled").click();

    expect(outlineOf("Enabled")).toBeTruthy();
    expect(outlineOf("Enabled")).not.toBe(pressed);
  });
});

describe("Move up and Move down on the row of a dictionary", () => {
  it("move it by one place (DICT-25)", async () => {
    await renderDictionaries("One", "Two", "Three");

    await rowButton("Three", "Move up").click();
    await expect.poll(rowNames).toEqual(["One", "Three", "Two"]);

    await rowButton("One", "Move down").click();
    await expect.poll(rowNames).toEqual(["Three", "One", "Two"]);
  });

  it("pass over the row of a failed import, which has neither", async () => {
    const harness = await renderDictionaries("One");
    await harness.importDictionaries(
      // Without its `.ifo`.
      ...dictionaryNamed("failed", "").slice(1),
      ...dictionaryNamed("Two", "Two"),
    );
    await expect.poll(rowNames).toEqual(["One", "failed", "Two"]);
    expect(rowButton("failed", "Move up").elements()).toEqual([]);
    expect(rowButton("failed", "Move down").elements()).toEqual([]);

    await rowButton("Two", "Move up").click();

    await expect.poll(rowNames).toEqual(["Two", "failed", "One"]);
  });

  it("are marked as unusable at the ends, where they do nothing", async () => {
    const harness = await renderDictionaries("One", "Two", "Three");
    /** The `aria-disabled` of "Move up" and "Move down" of every row. */
    const unusable = () =>
      ["One", "Two", "Three"].map((name) =>
        ["Move up", "Move down"].map((label) =>
          rowButton(name, label).element().getAttribute("aria-disabled"),
        ),
      );

    expect(unusable()).toEqual([
      ["true", "false"],
      ["false", "false"],
      ["false", "true"],
    ]);

    // A click waits for a button that is not `aria-disabled`; the keys do not.
    for (const [name, label] of [
      ["One", "Move up"],
      ["Three", "Move down"],
    ] as const) {
      (rowButton(name, label).element() as HTMLElement).focus();
      await userEvent.keyboard("{Enter}");
    }
    await settled();
    expect(harness.dictionaries.map(({ name }) => name)).toEqual([
      "One",
      "Two",
      "Three",
    ]);
  });
});
