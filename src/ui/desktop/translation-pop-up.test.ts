// The Translation pop-up of the desktop UI: how it opens, and what it shows while
// no dictionary is connected, or while that is not known yet (POP-7, POP-11, POP-12).
import { describe, expect, it } from "vitest";

import { read } from "../../core/observable.ts";
import { AppHarness } from "../../core/testing/app-harness.ts";
import { FakeDictionaryStore } from "../../core/testing/fake-dictionary-store.ts";
import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  clickText,
  connected,
  popUp,
  popUpButton,
  popUpWord,
  tab,
} from "../shared/testing/translation-pop-up.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

describe("a click on a Word", () => {
  it.each([
    [1, "Don't"],
    [2, "Panik"],
  ] as const)(
    "of Track %i opens the pop-up, which names it",
    async (track, word) => {
      await renderWithCues();
      expect(popUp.elements()).toEqual([]);

      await clickText(word, track);

      await expect.element(popUpWord).toHaveTextContent(word);
      await expect.element(popUp).toHaveAccessibleName(word);
    },
  );
});

describe("the pop-up without a dictionary (POP-12)", () => {
  it("says so, and its button opens the dictionary settings", async () => {
    const { app } = await renderWithCues();
    await clickText("panic");
    await expect
      .element(popUp.getByText("No dictionary is connected"))
      .toBeVisible();

    await popUpButton("Connect a dictionary").click();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(app.openPanel)).toBe("dictionaries");
  });
});

describe("the pop-up before the stored dictionaries are read", () => {
  it("says that it looks the Word up, without a button, until their Tabs come", async () => {
    const earlier = new AppHarness();
    await earlier.importDictionaries(...dictionaryNamed("one", "English"));
    const { dictionaryStore } = earlier;
    const letGo = dictionaryStore.holdOpen();
    await renderWithCues({}, { dictionaryStore });

    await clickText("panic");

    await expect.element(popUp.getByText("Looking up…")).toBeVisible();
    expect(popUp.getByRole("button").elements()).toEqual([
      popUpButton("Close").element(),
    ]);

    letGo();
    await expect.element(tab("English")).toBeVisible();
  });

  it.each([
    {
      known: "there are none",
      failure: null,
      text: "No dictionary is connected",
    },
    {
      known: "their store does not open",
      failure: new Error("in use"),
      text: /^Dictionaries are unavailable/,
    },
  ])(
    "says so by itself once it is known that $known",
    async ({ failure, text }) => {
      const dictionaryStore = new FakeDictionaryStore();
      const letGo = dictionaryStore.holdOpen();
      if (failure) dictionaryStore.failOpen(failure);
      await renderWithCues({}, { dictionaryStore });
      await clickText("panic");
      // Puts the focus in the pop-up, where it has to stay.
      await popUp.getByText("Looking up…").click();
      await expect.element(popUp).toHaveFocus();

      letGo();

      await expect.element(popUp.getByText(text)).toBeVisible();
      expect(popUp.getByText("Looking up…").elements()).toEqual([]);
      await expect.element(popUp).toHaveFocus();
    },
  );

  it("shows the Tabs that are there already", async () => {
    const dictionaryStore = new FakeDictionaryStore();
    dictionaryStore.holdOpen();
    const other = new FakeTranslationSource({ name: "Online" });
    await renderWithCues({}, { dictionaryStore, ...connected(other) });

    await clickText("panic");

    await expect.element(tab("Online")).toBeVisible();
  });
});

describe("the pop-up while only a failed import is listed", () => {
  it("says that no dictionary is connected (POP-12)", async () => {
    const harness = await renderWithCues();
    const [, ...withoutIfo] = dictionaryNamed("one", "English");
    await harness.importDictionaries(...withoutIfo);
    expect(harness.dictionaries).toMatchObject([{ state: "failed" }]);

    await clickText("panic");

    await expect.element(popUpButton("Connect a dictionary")).toBeVisible();
  });
});

describe("the pop-up without an enabled dictionary (POP-21)", () => {
  it("says so, and its button opens the dictionary settings", async () => {
    const harness = await renderWithCues();
    await harness.importDictionaries(...dictionaryNamed("one", "English"));
    const [row] = harness.dictionaries;
    harness.app.commands.run({
      id: "dict.set-enabled",
      args: { dictionary: row!.id, enabled: false },
    });

    await clickText("panic");

    await expect
      .element(popUp.getByText("No dictionary is enabled"))
      .toBeVisible();
    await popUpButton("Dictionary settings").click();
    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(harness.app.openPanel)).toBe("dictionaries");
  });

  it("says so too when the only one is damaged since the start", async () => {
    const earlier = new AppHarness();
    await earlier.importDictionaries(...dictionaryNamed("one", "English"));
    const { dictionaryStore } = earlier;
    dictionaryStore.damage(earlier.dictionaries[0]!.id);
    await renderWithCues({}, { dictionaryStore });

    await clickText("panic");

    await expect.element(popUpButton("Dictionary settings")).toBeVisible();
  });
});
