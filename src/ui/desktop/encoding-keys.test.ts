// The keys and the focus of the Encoding list, and what closes it (PLAY-16,
// PLAY-27).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import {
  encodingButton,
  encodingItem,
  encodingList,
  openList,
} from "../shared/testing/encoding.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { renderLoaded } from "./testing/render-menu.ts";

/** Sets the volume of the app to half, so that a step either way shows. */
function halveVolume({ app }: AppHarness): void {
  app.commands.run({ id: "play.set-volume", args: { volume: 0.5 } });
}

/** Whether `element` is all within the box of `container`. */
function within(element: Element, container: Element): boolean {
  const inner = element.getBoundingClientRect();
  const outer = container.getBoundingClientRect();
  return inner.top >= outer.top && inner.bottom <= outer.bottom;
}

describe("the Encoding list that opens", () => {
  it.each([1, 2] as const)(
    "of Track %i has the focus on the checked item, scrolled into view",
    async (track: TrackNumber) => {
      await page.viewport(320, 360);
      const harness = await renderLoaded(track);
      harness.app.commands.run({
        id: "sub.set-encoding",
        args: { track, encoding: "windows-1252" },
      });

      await encodingButton(track).click();

      const item = encodingItem(track, "windows-1252");
      await expect.element(item).toHaveFocus();
      const list = item.element().closest('[role="menu"]')!;
      // The list is too low to show it without scrolling.
      expect(list.scrollTop).toBeGreaterThan(0);
      expect(within(item.element(), list)).toBe(true);
    },
  );

  it("is on Auto while the choice is automatic", async () => {
    await renderLoaded(1);

    await openList(1);

    await expect.element(encodingItem(1, "Auto (UTF-8)")).toHaveFocus();
  });
});

describe("Up and Down with the Encoding list open", () => {
  it.each([1, 2] as const)(
    "move through all encodings of Track %i and stay at the ends, not the volume (PLAY-27)",
    async (track) => {
      const harness = await renderLoaded(track);
      halveVolume(harness);
      await openList(track);
      /** Asserts on the list item of this encoding. */
      const item = (name: string) => expect.element(encodingItem(track, name));

      await userEvent.keyboard("[ArrowUp]");
      await item("Auto (UTF-8)").toHaveFocus();
      // Down through Unicode into the next group.
      await userEvent.keyboard("[ArrowDown>4/]");
      await item("windows-1252").toHaveFocus();
      await userEvent.keyboard("[ArrowUp]");
      await item("UTF-16BE").toHaveFocus();
      await userEvent.keyboard("[ArrowDown>40/]");
      await item("windows-1258").toHaveFocus();

      expect(harness.engine.volume).toBe(0.5);
    },
  );

  it("go to the checked item from the button of the list", async () => {
    const harness = await renderLoaded(1);
    halveVolume(harness);
    await openList(1);
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(encodingButton(1)).toHaveFocus();

    await userEvent.keyboard("[ArrowDown]");

    await expect.element(encodingItem(1, "Auto (UTF-8)")).toHaveFocus();
    expect(harness.engine.volume).toBe(0.5);
  });

  it("set the volume while no list is open", async () => {
    const harness = await renderLoaded(1);
    halveVolume(harness);
    (encodingButton(1).element() as HTMLElement).focus();

    await userEvent.keyboard("[ArrowDown]");

    expect(harness.engine.volume).toBe(0.45);
  });
});

describe("Enter and Space with the Encoding list open", () => {
  it.each([1, 2] as const)(
    "choose the item of Track %i only with Enter (PLAY-27)",
    async (track) => {
      const harness = await renderLoaded(track);
      await openList(track);
      // To windows-1252.
      await userEvent.keyboard("[ArrowDown>4/]");

      await userEvent.keyboard("[Space]");
      expect(read(harness.engine.playback).paused).toBe(false);
      await userEvent.keyboard("[Space]");
      expect(read(harness.engine.playback).paused).toBe(true);
      // Space has not chosen the item with the focus.
      expect(read(harness.track(track).encoding).encoding).toBe("UTF-8");
      await expect.element(encodingItem(track, "windows-1252")).toHaveFocus();

      await userEvent.keyboard("[Enter]");

      expect(read(harness.track(track).encoding)).toEqual({
        encoding: "windows-1252",
        chosenBy: "manual",
      });
      await expect.element(encodingList(track)).not.toBeInTheDocument();
      await expect.element(encodingButton(track)).toHaveFocus();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});

describe("Esc with the Encoding list open", () => {
  it.each([1, 2] as const)(
    "closes the list of Track %i first and then the menu, in fullscreen too (PLAY-16, PLAY-27)",
    async (track) => {
      const harness = await renderLoaded(track);
      harness.app.commands.run({ id: "play.toggle-fullscreen" });
      await openList(track);
      await userEvent.keyboard("[ArrowDown]");

      await userEvent.keyboard("[Escape]");

      await expect.element(encodingList(track)).not.toBeInTheDocument();
      await expect.element(encodingButton(track)).toHaveFocus();
      await expect
        .element(encodingButton(track))
        .toHaveAttribute("aria-expanded", "false");
      await expect.element(subtitlesMenu).toBeVisible();
      expect(read(harness.track(track).encoding).chosenBy).toBe("utf-8");
      expect(read(harness.fullscreen.active)).toBe(true);

      await userEvent.keyboard("[Escape]");

      await expect.element(subtitlesMenu).not.toBeInTheDocument();
      await expect.element(subtitlesButton).toHaveFocus();
      expect(read(harness.fullscreen.active)).toBe(true);

      // With both closed the next Esc is the app's again.
      await userEvent.keyboard("[Escape]");
      expect(read(harness.fullscreen.active)).toBe(false);
    },
  );

  it("closes only the list, also when it is held (PLAY-27)", async () => {
    await renderLoaded(1);
    await openList(1);

    await userEvent.keyboard("[Escape>3/]");

    await expect.element(encodingList(1)).not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
    await expect.element(encodingButton(1)).toHaveFocus();
  });
});
