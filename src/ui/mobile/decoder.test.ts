// What the mobile UI shows about the decoder of old video formats (ADR 0005), and
// that it fits a phone and a finger (UI-11).
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { appMenuButton } from "../shared/testing/app-menu.ts";
import { emptyArea, offer, withoutDecoder } from "../shared/testing/decoder.ts";
import {
  ABOUT_LINKS,
  describeDecoderAbout,
} from "../shared/testing/decoder-about-suite.ts";
import { describeDecoderOffer } from "../shared/testing/decoder-offer-suite.ts";
import { describeDecoderSettings } from "../shared/testing/decoder-settings-suite.ts";
import { button } from "../shared/testing/locators.ts";
import { boxOf, reachable, textContrasts } from "../shared/testing/looks.ts";
import { aboutPanel, settingsPanel } from "../shared/testing/settings.ts";
import { renderMobile } from "./testing/render-mobile.ts";
import {
  beyondTheSides,
  controls,
  SCREENS,
  tooSmall,
} from "./testing/targets.ts";

describeDecoderOffer(renderMobile);
describeDecoderSettings(renderMobile);
describeDecoderAbout(renderMobile);

/** Whether nothing in `element` reaches beyond it sideways. */
const fitsAcross = (element: Element) =>
  element.scrollWidth <= element.clientWidth;

describe.each(SCREENS)("on a screen of %i by %i px", (width, height) => {
  /** Each of these can be pressed, once scrolled to, and none is too small. */
  function expectAllInReach(count: number, within?: Element): void {
    expect(tooSmall()).toEqual([]);
    expect(beyondTheSides()).toEqual([]);
    const all = controls(within);
    expect(all).toHaveLength(count);
    expect(all.filter((each) => !reachable(each))).toEqual([]);
  }

  it("has the question with all of its buttons, and the app menu", async () => {
    await page.viewport(width, height);
    await renderMobile(withoutDecoder());
    await expect.element(offer).toBeVisible();

    // Download, Not now, Open file and the button of the app menu.
    expectAllInReach(4);
    const menu = boxOf(appMenuButton);
    for (const name of ["Download", "Not now", "Open file"]) {
      const box = boxOf(button(name));
      const apart =
        box.right <= menu.left ||
        box.bottom <= menu.top ||
        box.top >= menu.bottom;
      expect(apart, name).toBe(true);
    }
  });

  it("has Download and Open file for a video with a very long name", async () => {
    await page.viewport(width, height);
    const harness = await renderMobile(withoutDecoder());
    harness.nextOpen({ reason: "needs-decoder" });

    await harness.open(`${"Holiday".repeat(30)}.avi`);
    // The Notice, which says the same, lies over a small screen until closed.
    await page
      .getByRole("alert")
      .getByRole("button", { name: "Close" })
      .click();

    await expect
      .element(emptyArea.getByRole("button", { name: "Download" }))
      .toBeVisible();
    // Download, Open file and the button of the app menu.
    expectAllInReach(3, emptyArea.element());
    expect(fitsAcross(emptyArea.element())).toBe(true);
  });

  it("has Download in Settings", async () => {
    await page.viewport(width, height);
    const { app } = await renderMobile(withoutDecoder());
    app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();

    // Back, the three choices and Download.
    expectAllInReach(5, settingsPanel.element());
  });

  it("has every link of About as high as a finger needs, and none cut off", async () => {
    await page.viewport(width, height);
    const { app } = await renderMobile();
    app.commands.run({ id: "app.open-about" });
    await expect.element(aboutPanel).toBeVisible();

    // Back and the links.
    expectAllInReach(1 + ABOUT_LINKS.length, aboutPanel.element());
    const content = aboutPanel.getByRole("list").first().element();
    expect(fitsAcross(content.parentElement!)).toBe(true);
  });
});

describe("the question on a screen too low for all of the video area", () => {
  it("can be scrolled to, from the name of the app on", async () => {
    await page.viewport(640, 260);
    await renderMobile(withoutDecoder());
    await expect.element(offer).toBeVisible();

    for (const part of [
      page.getByRole("heading", { level: 1 }),
      button("Download"),
      button("Open file"),
    ]) {
      expect(reachable(part.element())).toBe(true);
    }
  });
});

describe("the texts about the decoder", () => {
  it("can be read (UI-11)", async () => {
    await page.viewport(360, 740);
    const { app } = await renderMobile(withoutDecoder());
    await expect.element(offer).toBeVisible();
    const inArea = textContrasts(page.getByTestId("empty-area").element());
    app.commands.run({ id: "app.open-settings" });
    await expect.element(settingsPanel).toBeVisible();
    const inSettings = textContrasts(settingsPanel.element());
    app.commands.run({ id: "app.open-about" });
    await expect.element(aboutPanel).toBeVisible();
    const inAbout = textContrasts(aboutPanel.element());

    for (const ratios of [inArea, inSettings, inAbout]) {
      for (const [text, ratio] of Object.entries(ratios)) {
        expect(ratio, text).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("a link of About under a finger", () => {
  it("shows that it is pressed by its own look", async () => {
    const { app } = await renderMobile();
    app.commands.run({ id: "app.open-about" });
    await expect.element(aboutPanel).toBeVisible();
    const link = aboutPanel.getByRole("link").first();
    const element = link.element();
    // No new tab in the test.
    element.addEventListener("click", (event) => event.preventDefault());
    /** What lies over the ground of the link. */
    const layer = () => getComputedStyle(element).backgroundImage;
    expect(layer()).toBe("none");
    // Read as it is pressed, however long the browser takes to get there.
    let whenPressed = "none";
    element.addEventListener("pointerdown", () => (whenPressed = layer()), {
      once: true,
    });

    await link.click();

    expect(whenPressed).not.toBe("none");
  });
});
