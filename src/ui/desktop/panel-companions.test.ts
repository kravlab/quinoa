// What goes away with the panel during playback, what stays, and what is left of
// its timer (PLAY-10).
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";

import { AppHarness } from "../../core/testing/app-harness.ts";
import Desktop from "./Desktop.svelte";
import {
  openSpeedMenu,
  panelShown,
  pass,
  pointer,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { renderPlaying } from "./testing/render-desktop.ts";

useFakeTime();

describe("the mouse cursor", () => {
  it("goes away and comes back with the panel", async () => {
    const harness = await renderPlaying();
    await harness.open("b.mp4", "notes.txt");
    await harness.engine.play();
    await tick();
    /** The cursor over the picture and over a button of a Notice. */
    const cursors = () =>
      [
        page.getByTestId("video-area").element(),
        // A button has a cursor of its own, which must go too.
        page.getByRole("button", { name: "Close" }).element(),
      ].map((element) => getComputedStyle(element).cursor);
    const shown = cursors();
    expect(shown).not.toContain("none");

    await pass(3_000);
    expect(cursors()).toEqual(["none", "none"]);

    await pointer("pointermove", { x: 100 });
    expect(cursors()).toEqual(shown);
  });
});

describe("the open Speed menu", () => {
  it("goes with the panel and does not come back with it", async () => {
    await renderPlaying();
    await openSpeedMenu();
    expect(page.getByRole("menu").elements()).toHaveLength(1);

    await pass(3_000);
    expect(page.getByRole("menu").elements()).toHaveLength(0);
    await pointer("pointermove", { x: 100 });

    expect(page.getByRole("menu").elements()).toHaveLength(0);
    const speed = page.getByRole("button", { name: /Speed/ }).element();
    expect(speed.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("the open Subtitles menu", () => {
  // It is opened without a pointer, which would be input. Its open state lives
  // longer than the panel, unlike that of the Speed menu. A browser whose window
  // is not focused, as behind the file dialog, sends no event when the panel
  // takes the focused element with it.
  it.each([
    ["is told", false],
    ["is not told", true],
  ])(
    "goes with the panel for good when it %s of the lost focus (PLAY-27)",
    async (_how, silent) => {
      await renderPlaying();
      (subtitlesButton.element() as HTMLElement).click();
      await tick();
      expect(subtitlesMenu.elements()).toHaveLength(1);
      /** Keeps the event from every listener after this one. */
      const swallow = (event: Event) => event.stopImmediatePropagation();
      if (silent) addEventListener("focusout", swallow, { capture: true });

      await pass(3_000);
      removeEventListener("focusout", swallow, { capture: true });
      expect(subtitlesMenu.elements()).toHaveLength(0);
      await pointer("pointermove", { x: 100 });

      expect(panelShown()).toBe(true);
      expect(subtitlesMenu.elements()).toHaveLength(0);
      const button = subtitlesButton.element();
      expect(button.getAttribute("aria-expanded")).toBe("false");
    },
  );
});

describe("a Notice while the panel is away", () => {
  it("stays, and can be used", async () => {
    const harness = await renderPlaying();
    // An error, which stays until it is closed.
    await harness.open("a.mp4", "b.mp4");
    await pass(3_000);
    expect(panelShown()).toBe(false);
    const alert = page.getByRole("alert");
    await expect.element(alert).toBeVisible();

    await alert.getByRole("button", { name: "Close" }).click();
    await tick();

    expect(harness.notices).toEqual([]);
  });
});

describe("a video opened next", () => {
  it("has the panel, and nothing left of the time of the last one", async () => {
    const harness = await renderPlaying();
    await pass(3_000);

    await harness.open("b.mp4");
    await tick();

    expect(panelShown()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("the UI that goes away", () => {
  it("leaves no timer behind", async () => {
    const harness = new AppHarness();
    const { unmount } = await render(Desktop, { app: harness.app });
    await harness.open("a.mp4");
    await harness.engine.play();
    await tick();
    expect(vi.getTimerCount()).toBe(1);

    await unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
