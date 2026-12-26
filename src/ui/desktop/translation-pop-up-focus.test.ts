// Where the focus in the Translation pop-up of the desktop UI goes when what has
// it goes: never back to the page.
import { describe, expect, it } from "vitest";

import {
  article,
  popUp,
  popUpButton,
  tab,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import { withHeldLookups } from "./testing/render-pop-up.ts";

describe("the focus on a Tab", () => {
  it("goes to the open Tab when its own goes", async () => {
    const { type, english, german } = await withHeldLookups();
    english.lookups[0]!.release();
    await tab("Czech").click();
    await expect.element(tab("Czech")).toHaveFocus();

    type.setSources([english, german]);

    await expect.element(tab("German")).toHaveFocus();
    await expect.element(tabPanel).toHaveAccessibleName("German");
  });

  it("goes along when another Tab opens without a choice of the user", async () => {
    const { english } = await withHeldLookups();
    (tab("English").element() as HTMLElement).focus();

    english.lookups[0]!.release();

    await expect.element(tab("German")).toHaveFocus();
    await expect.element(tabPanel).toHaveAccessibleName("German");
  });

  it("goes to the pop-up when no Tab is left", async () => {
    const { type } = await withHeldLookups();
    await tab("English").click();

    type.setSources([]);

    await expect.element(tab("English")).not.toBeInTheDocument();
    await expect.element(popUp).toHaveFocus();
  });
});

describe("the focus on the button of the message without Tabs", () => {
  it("goes to the pop-up when a first Tab comes in its place", async () => {
    const { type, german } = await withHeldLookups();
    type.setSources([]);
    const connect = popUpButton("Connect a dictionary");
    await expect.element(connect).toBeVisible();
    (connect.element() as HTMLElement).focus();

    type.setSources([german]);

    await expect.element(tab("German")).toBeVisible();
    await expect.element(popUp).toHaveFocus();
  });
});

describe("the focus on Retry", () => {
  it("goes to what the Tab shows, which has the article then", async () => {
    const { german } = await withHeldLookups();
    german.fail("panic", {
      code: "dict.not-readable",
      params: { dictionary: "German" },
    });
    await tab("German").click();
    german.lookups[0]!.release();
    const retry = tabPanel.getByRole("button", { name: "Retry" });
    await expect.element(retry).toBeVisible();
    german.setArticles("panic", [article("panic", "die Panik")]);

    await retry.click();

    await expect.element(tabPanel).toHaveTextContent("Looking up…");
    await expect.element(tabPanel).toHaveFocus();
    german.lookups[1]!.release();
    await expect.element(tabPanel).toHaveTextContent("die Panik");
    await expect.element(tabPanel).toHaveFocus();
  });
});
