// How a dictionary is removed: with a confirmation inside its row (DICT-32, ERR-3).
import { beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { settled } from "../../core/testing/app-harness.ts";
import {
  rowButton,
  rowNames,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import { renderDictionaries } from "./testing/render-dictionaries.ts";

describe("Remove on the row of a dictionary", () => {
  it("turns into Confirm remove, which removes the dictionary (DICT-32)", async () => {
    const harness = await renderDictionaries("One", "Two");
    const remove = rowButton("One", "Remove").element();

    await rowButton("One", "Remove").click();

    const confirm = rowButton("One", "Confirm remove");
    await expect.element(confirm).toBeVisible();
    expect(confirm.element()).toBe(remove);
    expect(rowButton("Two", "Remove").elements()).toHaveLength(1);
    expect(harness.dictionaries).toHaveLength(2);

    await confirm.click();

    await expect.poll(rowNames).toEqual(["Two"]);
    expect(harness.dictionaries).toHaveLength(1);
  });

  it("is not confirmed by the second click of a double click", async () => {
    const harness = await renderDictionaries("One");

    await rowButton("One", "Remove").dblClick();
    await settled();

    expect(harness.dictionaries).toHaveLength(1);
    await rowButton("One", "Confirm remove").click();
    await settled();
    expect(harness.dictionaries).toEqual([]);
  });

  it("is not confirmed by the repeats of a held key, but by the next press", async () => {
    const harness = await renderDictionaries("One", "Two");
    (rowButton("One", "Remove").element() as HTMLElement).focus();

    await userEvent.keyboard("{Enter>5/}");
    await settled();
    expect(harness.dictionaries).toHaveLength(2);
    expect(rowButton("One", "Confirm remove").elements()).toHaveLength(1);

    await userEvent.keyboard("{Enter}");
    await expect.poll(rowNames).toEqual(["Two"]);
  });

  it("is itself again once the focus leaves it", async () => {
    const harness = await renderDictionaries("One");
    const remove = rowButton("One", "Remove");
    await remove.click();
    await expect.element(rowButton("One", "Confirm remove")).toBeVisible();

    await userEvent.tab();

    await expect.element(remove).toBeVisible();
    await remove.click();
    await settled();
    expect(harness.dictionaries).toHaveLength(1);
  });

  describe("where a press takes the focus from every button (Safari)", () => {
    beforeEach(() => {
      const controller = new AbortController();
      window.addEventListener(
        "mousedown",
        (event) => {
          if (event.defaultPrevented) return;
          event.preventDefault();
          (document.activeElement as HTMLElement).blur();
        },
        { signal: controller.signal },
      );
      return () => controller.abort();
    });

    it("can be left by a click elsewhere", async () => {
      await renderDictionaries("One");
      const remove = rowButton("One", "Remove");
      await remove.click();
      await expect.element(rowButton("One", "Confirm remove")).toBeVisible();

      await settings.getByRole("heading", { name: "Dictionaries" }).click();

      await expect.element(remove).toBeVisible();
    });

    it("can be confirmed", async () => {
      const harness = await renderDictionaries("One");
      await rowButton("One", "Remove").click();

      await rowButton("One", "Confirm remove").click();

      await expect.poll(() => harness.dictionaries).toEqual([]);
    });
  });
});
