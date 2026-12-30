// What the desktop UI shows while the store of the dictionaries does not open
// (STORE-19, ERR-4).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { FakeDictionaryStore } from "../../core/testing/fake-dictionary-store.ts";
import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import {
  addButton,
  dictionaryList,
  openSettings,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import {
  clickText,
  connected,
  popUp,
  popUpButton,
  tab,
} from "../shared/testing/translation-pop-up.ts";
import { renderDesktop } from "./testing/render-desktop.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

const TEXT =
  "Dictionaries are unavailable: their storage cannot be opened. Close other Quinoa windows, then reload the page.";

/** What an app is wired to whose store does not open. */
function withoutStore() {
  const dictionaryStore = new FakeDictionaryStore();
  dictionaryStore.failOpen(new Error("in use"));
  return { dictionaryStore };
}

describe("a dictionary store that does not open", () => {
  it("is told in the settings, in place of the button and the list", async () => {
    const harness = await renderDesktop(withoutStore());
    // No Notice tells it.
    expect(page.getByRole("alert").elements()).toEqual([]);

    await openSettings(harness);

    await expect
      .element(settings.getByRole("alert").getByText(TEXT, { exact: true }))
      .toBeVisible();
    expect(addButton.elements()).toEqual([]);
    expect(dictionaryList.elements()).toEqual([]);
  });

  it("is told in the pop-up, in place of the way to connect one", async () => {
    await renderWithCues({}, withoutStore());

    await clickText("panic");

    await expect
      .element(popUp.getByRole("alert").getByText(TEXT, { exact: true }))
      .toBeVisible();
    expect(popUp.getByText("No dictionary is connected").elements()).toEqual(
      [],
    );
    expect(popUpButton("Connect a dictionary").elements()).toEqual([]);
  });

  it("does not take the place of the Tabs in the pop-up", async () => {
    const other = new FakeTranslationSource({ name: "Online" });
    await renderWithCues({}, { ...withoutStore(), ...connected(other) });

    await clickText("panic");

    await expect.element(tab("Online")).toBeVisible();
    expect(popUp.getByRole("alert").elements()).toEqual([]);
  });
});
