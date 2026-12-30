// How the Tabs of the Translation pop-up of the desktop UI tell by their looks
// which of them have nothing to show (POP-10, POP-13).
import { beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import { contrast, textContrasts } from "../shared/testing/looks.ts";
import {
  article,
  clickText,
  connected,
  popUp,
  tab,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

/** How the Tab with this name is drawn, apart from its size. */
function looksOf(name: string) {
  const { color, backgroundColor, borderTopStyle } = getComputedStyle(
    tab(name).element(),
  );
  return { color, backgroundColor, borderTopStyle };
}

/** Demands the 4.5 of level AA for the name of every Tab. */
function expectReadableTabs(): void {
  const contrasts = textContrasts(popUp.getByRole("tablist").element());
  expect(Object.keys(contrasts)).toHaveLength(5);
  for (const [text, ratio] of Object.entries(contrasts)) {
    expect(ratio, text).toBeGreaterThanOrEqual(4.5);
  }
}

/**
 * "panic" is clicked, with a Tab for each way a lookup can stand: "Found" is open,
 * "Also found", "Running", "Nothing" and "Failed" are not.
 */
beforeEach(async () => {
  const sources = ["Found", "Also found", "Running", "Nothing", "Failed"].map(
    (name) => new FakeTranslationSource({ id: name, name }),
  );
  const [found, alsoFound, running, , failed] = sources;
  found!.setArticles("panic", [article("panic", "sudden fear")]);
  alsoFound!.setArticles("panic", [article("panic", "an alarm")]);
  running!.holdLookups();
  failed!.fail("panic", {
    code: "dict.not-readable",
    params: { dictionary: "Failed" },
  });
  await renderWithCues({}, connected(...sources));
  await clickText("panic");
  await expect.element(tabPanel).toHaveTextContent("sudden fear");
});

describe("a Tab without a result", () => {
  it("is dimmed, and so is a failed one, but none that still looks up", () => {
    const usual = looksOf("Also found");

    expect(looksOf("Running")).toEqual(usual);
    expect(looksOf("Nothing").color).not.toBe(usual.color);
    // Not by the colour alone.
    expect(looksOf("Nothing").borderTopStyle).not.toBe(usual.borderTopStyle);
    expect(looksOf("Failed")).toEqual(looksOf("Nothing"));
    expectReadableTabs();
  });

  it("is dimmed also while it is the chosen one, and marked as that", async () => {
    const usual = looksOf("Found");
    const other = looksOf("Failed");

    await tab("Nothing").click();
    await userEvent.unhover(document.body);

    const chosen = looksOf("Nothing");
    expect(chosen.backgroundColor).not.toBe(usual.backgroundColor);
    expect(
      contrast(chosen.backgroundColor, other.backgroundColor),
    ).toBeGreaterThanOrEqual(3);
    expectReadableTabs();
  });

  it("stays readable under the pointer", async () => {
    await tab("Nothing").hover();

    expectReadableTabs();
  });
});
