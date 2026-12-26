// Which Tab of the Translation pop-up of the desktop UI is open, before and after
// the user has chosen one (POP-10).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { tab, tabPanel } from "../shared/testing/translation-pop-up.ts";
import { withHeldLookups } from "./testing/render-pop-up.ts";

describe("the open Tab before the user has chosen one", () => {
  it("moves on to the first with a result, or one that may still get it", async () => {
    const { english } = await withHeldLookups();

    english.lookups[0]!.release();

    await expect.element(tabPanel).toHaveAccessibleName("German");
    await expect
      .element(tab("German"))
      .toHaveAttribute("aria-selected", "true");
  });
});

describe("the Tab the user has chosen", () => {
  it("stays open whatever the lookups find", async () => {
    const { english, german, czech } = await withHeldLookups();
    await tab("Czech").click();

    for (const { lookups } of [czech, english, german]) lookups[0]!.release();

    await expect.element(tabPanel).toHaveTextContent("Not found");
    await expect.element(tabPanel).toHaveAccessibleName("Czech");
  });

  it("gives way, when it goes, to the one that is open without a choice", async () => {
    const { type, english, german } = await withHeldLookups();
    await tab("Czech").click();
    for (const { lookups } of [english, german]) lookups[0]!.release();
    await expect.element(tabPanel).toHaveAccessibleName("Czech");

    type.setSources([english, german]);

    await expect.element(tab("Czech")).not.toBeInTheDocument();
    await expect.element(tabPanel).toHaveAccessibleName("German");
  });

  it("is found by the keys from the one that was open", async () => {
    const { english } = await withHeldLookups();
    english.lookups[0]!.release();
    await expect.element(tabPanel).toHaveAccessibleName("German");
    (tab("German").element() as HTMLElement).focus();

    await userEvent.keyboard("[ArrowRight]");

    await expect.element(tabPanel).toHaveAccessibleName("Czech");
    await expect.element(tab("Czech")).toHaveFocus();
  });
});
