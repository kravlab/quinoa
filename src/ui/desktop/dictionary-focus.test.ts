// Where the focus is when the rows of the imported dictionaries move, change or go
// (DICT-25, DICT-31, DICT-32). For the rows of imports see dictionary-rows.test.ts.
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  addButton,
  rowButton,
  rowNames,
} from "../shared/testing/dictionary-settings.ts";
import {
  renderDamagedAtStart,
  renderFoundDamaged,
  renderDictionaries,
} from "./testing/render-dictionaries.ts";

/** Puts the focus on the button of a row, and returns the button. */
function focusOn(dictionary: string, button: string): HTMLElement {
  const element = rowButton(dictionary, button).element() as HTMLElement;
  element.focus();
  return element;
}

describe("the focus on a button that moves a dictionary", () => {
  it.each([
    {
      button: "Move up",
      name: "Three",
      orders: ["One Three Two", "Three One Two", "Three One Two"],
    },
    {
      button: "Move down",
      name: "One",
      orders: ["Two One Three", "Two Three One", "Two Three One"],
    },
  ])(
    "stays on $button at every press, also at the end",
    async ({ button, name, orders }) => {
      await renderDictionaries("One", "Two", "Three");
      const pressed = focusOn(name, button);

      for (const order of orders) {
        await userEvent.keyboard("{Enter}");

        await expect.poll(rowNames).toEqual(order.split(" "));
        expect(document.activeElement).toBe(pressed);
      }
    },
  );
});

describe("the focus on Pick files again of a damaged dictionary", () => {
  it.each([
    { found: "by a lookup", name: "One", render: renderFoundDamaged },
    {
      found: "at the start",
      name: "Unknown dictionary",
      render: renderDamagedAtStart,
    },
  ])(
    "goes to Add dictionaries once another took its place, found $found",
    async ({ name, render }) => {
      const { fileAccess, dictionaryStore } = await render("One", "Two");
      await expect.poll(rowNames).toEqual([name, "Two"]);
      const letGo = dictionaryStore.holdImports(0.5);
      fileAccess.nextPick(dictionaryNamed("again", "One"));
      const pressed = focusOn(name, "Pick files again");

      await userEvent.keyboard("{Enter}");
      await expect.poll(rowNames).toEqual([name, "Two", "again"]);
      expect(document.activeElement).toBe(pressed);

      letGo();
      await expect.poll(rowNames).toEqual(["One", "Two"]);
      await expect.element(pressed).not.toBeInTheDocument();
      expect(document.activeElement).toBe(addButton.element());
    },
  );
});

describe("the focus once a dictionary is removed", () => {
  it("goes to Remove of the next row, or of the one before the last", async () => {
    await renderDictionaries("One", "Two", "Three");
    focusOn("Two", "Remove");

    await userEvent.keyboard("{Enter}{Enter}");

    await expect.poll(rowNames).toEqual(["One", "Three"]);
    expect(document.activeElement).toBe(rowButton("Three", "Remove").element());

    await userEvent.keyboard("{Enter}{Enter}");

    await expect.poll(rowNames).toEqual(["One"]);
    expect(document.activeElement).toBe(rowButton("One", "Remove").element());
  });

  it("goes to Add dictionaries when no other can be removed", async () => {
    const harness = await renderDictionaries("One");
    // Without its `.ifo`: its row has nothing to remove.
    await harness.importDictionaries(...dictionaryNamed("two", "").slice(1));
    await expect.poll(rowNames).toEqual(["One", "two"]);
    focusOn("One", "Remove");

    await userEvent.keyboard("{Enter}{Enter}");

    await expect.poll(rowNames).toEqual(["two"]);
    expect(document.activeElement).toBe(addButton.element());
  });
});
