// The Speed menu of the desktop UI (PLAY-4, PLAY-12, PLAY-25).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

const button = page.getByRole("button", { name: /Speed/ });
const menu = page.getByRole("menu", { name: "Speed" });
const items = page.getByRole("menuitemradio");
/** The item of the menu for the speed of this name. */
const item = (name: string) =>
  page.getByRole("menuitemradio", { name, exact: true });

/** The names of the items marked as the current speed. */
const checked = () =>
  items
    .elements()
    .filter((each) => each.getAttribute("aria-checked") === "true")
    .map((each) => each.textContent.trim());

describe("the Speed menu button", () => {
  it("shows the speed of the video, and names it", async () => {
    await renderPlayer();
    await expect.element(button).toHaveTextContent("1×");
    await expect.element(button).toHaveAccessibleName("Speed: 1×");

    await userEvent.keyboard("[BracketRight]");

    await expect.element(button).toHaveTextContent("1.25×");
    await expect.element(button).toHaveAccessibleName("Speed: 1.25×");
  });
});

describe("the open Speed menu", () => {
  it("lists the seven speeds and is on the current one (PLAY-12)", async () => {
    await renderPlayer();
    await expect.element(button).toHaveAttribute("aria-haspopup", "menu");
    await expect.element(button).toHaveAttribute("aria-expanded", "false");

    await button.click();

    await expect.element(button).toHaveAttribute("aria-expanded", "true");
    await expect.element(menu).toBeVisible();
    expect(items.elements().map((each) => each.textContent.trim())).toEqual([
      "0.5×",
      "0.75×",
      "1×",
      "1.25×",
      "1.5×",
      "1.75×",
      "2×",
    ]);
    await expect.element(item("1×")).toHaveFocus();
    await expect.element(item("1×")).toBeChecked();
    expect(checked()).toEqual(["1×"]);
  });

  it("sets the chosen speed, closes and gives the focus back", async () => {
    const { engine } = await renderPlayer();
    await button.click();

    await item("1.5×").click();

    expect(engine.speed).toBe(1.5);
    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(button).toHaveFocus();
    await expect.element(button).toHaveAttribute("aria-expanded", "false");
  });

  it("moves between its items with Up and Down, not the volume", async () => {
    const { engine } = await renderPlayer();
    engine.setVolume(0.5);
    await button.click();

    await userEvent.keyboard("[ArrowDown]");
    await expect.element(item("1.25×")).toHaveFocus();
    await userEvent.keyboard("[ArrowUp][ArrowUp]");
    await expect.element(item("0.75×")).toHaveFocus();

    // No wrapping around at the ends, as with the speed itself (PLAY-22).
    await userEvent.keyboard("[ArrowUp][ArrowUp]");
    await expect.element(item("0.5×")).toHaveFocus();
    await userEvent.keyboard("[ArrowDown>8/]");
    await expect.element(item("2×")).toHaveFocus();

    expect(engine.volume).toBe(0.5);
  });

  it("goes back to the current item from its button with Down", async () => {
    const { engine } = await renderPlayer();
    await button.click();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(button).toHaveFocus();
    await expect.element(menu).toBeVisible();

    await userEvent.keyboard("[ArrowDown]");

    await expect.element(item("1×")).toHaveFocus();
    expect(engine.volume).toBe(1);
  });

  it("chooses the item it is on with Enter (PLAY-25)", async () => {
    const { engine } = await renderPlayer();
    await button.click();

    await userEvent.keyboard("[ArrowDown][Enter]");

    expect(engine.speed).toBe(1.25);
    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(button).toHaveFocus();
  });

  it("is all that Esc closes: fullscreen stays (PLAY-25)", async () => {
    const { fullscreen } = await renderPlayer();
    await userEvent.keyboard("[KeyF]");
    await button.click();

    await userEvent.keyboard("[Escape]");

    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(button).toHaveFocus();
    expect(read(fullscreen.active)).toBe(true);

    // With the menu closed the next Esc is the app's again.
    await userEvent.keyboard("[Escape]");
    expect(read(fullscreen.active)).toBe(false);
  });

  it("stays open while Space plays and pauses (PLAY-25)", async () => {
    const { engine } = await renderPlayer();
    await button.click();
    await userEvent.keyboard("[ArrowDown]");

    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(false);
    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(true);

    // Space has not chosen the item with the focus.
    expect(engine.speed).toBe(1);
    await expect.element(item("1.25×")).toHaveFocus();
  });

  it("marks the speed that the keys step to", async () => {
    await renderPlayer();
    await button.click();

    await userEvent.keyboard("[BracketLeft]");

    await expect.element(item("0.75×")).toBeChecked();
    expect(checked()).toEqual(["0.75×"]);
    // The focus stays on the item it was on.
    await expect.element(item("1×")).toHaveFocus();
  });
});

describe("the Speed menu closes", () => {
  it("on a click on its button, and stays closed", async () => {
    await renderPlayer();
    await button.click();
    await expect.element(menu).toBeVisible();

    await button.click();

    await expect.element(button).toHaveFocus();
    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(button).toHaveAttribute("aria-expanded", "false");
  });

  it("on a click outside of it", async () => {
    await renderPlayer();
    await button.click();
    await expect.element(menu).toBeVisible();

    await page.getByTestId("video-area").click();

    await expect.element(menu).not.toBeInTheDocument();
  });

  it("when the focus moves on to another control", async () => {
    await renderPlayer();
    await button.click();
    await expect.element(item("1×")).toHaveFocus();

    await userEvent.keyboard("{Tab}");

    await expect.element(menu).not.toBeInTheDocument();
  });
});
