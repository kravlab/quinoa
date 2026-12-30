// What closes the Encoding list of the Subtitles menu: one list is open at a
// time, and only while the focus is at it (PLAY-27).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { TrackNumber } from "../../core/subtitles/track-number.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import {
  encodingButton,
  encodingItem,
  encodingList,
  openList,
} from "../shared/testing/encoding.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { renderLoaded } from "./testing/render-menu.ts";

/** The desktop UI with the menu open and both tracks loaded. */
async function renderBoth(window: { width: number; height: number }) {
  await page.viewport(window.width, window.height);
  const harness = await renderLoaded(1);
  await harness.pickFile(2, srtFile("b.srt"));
  await expect.element(encodingButton(2)).toBeVisible();
  return harness;
}

/** A window in which the menu fits, and one in which it has to scroll. */
const WINDOWS = [
  ["a high", { width: 900, height: 900 }],
  ["a low", { width: 900, height: 450 }],
] as const;

describe.each(WINDOWS)("the Encoding lists in %s window", (_name, window) => {
  it.each([
    [1, 2],
    [2, 1],
  ] as const)(
    "change over from Track %i to Track %i with one click",
    async (from, to) => {
      await renderBoth(window);
      await openList(from);

      await encodingButton(to).click();

      await expect.element(encodingList(to)).toBeVisible();
      await expect.element(encodingList(from)).not.toBeInTheDocument();
      await expect
        .element(encodingButton(from))
        .toHaveAttribute("aria-expanded", "false");
      await expect.element(encodingItem(to, "Auto (UTF-8)")).toHaveFocus();
    },
  );

  it.each([1, 2] as const)(
    "do not eat a click above the list of Track %i, which closes it",
    async (track) => {
      const harness = await renderBoth(window);
      await openList(track);

      await rowButton(track, "Show").click();

      await expect.element(encodingList(track)).not.toBeInTheDocument();
      expect(read(harness.track(track).visible)).toBe(false);
      await expect.element(rowButton(track, "Show")).toHaveFocus();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});

describe("the Encoding list closes", () => {
  it("on a click on a part of the menu that takes no focus", async () => {
    await renderLoaded(1);
    await openList(1);

    await subtitlesMenu.getByText("Track 2", { exact: true }).click();

    await expect.element(encodingList(1)).not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
  });

  it("when the focus moves on to another control of the menu", async () => {
    await renderLoaded(1);
    await openList(1);

    await userEvent.keyboard("{Tab}");

    await expect.element(rowButton(2, "Pick file")).toHaveFocus();
    await expect.element(encodingList(1)).not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
  });

  // The native context menu may take the release, so the press alone counts.
  it("on a right click on another control, and leaves the keys to the menu", async () => {
    const { app, engine } = await renderLoaded(1);
    app.commands.run({ id: "play.set-volume", args: { volume: 0.5 } });
    await openList(1);

    await rowButton(2, "Pick file").click({ button: "right" });

    await expect.element(encodingList(1)).not.toBeInTheDocument();
    await expect.element(rowButton(2, "Pick file")).toHaveFocus();
    await userEvent.keyboard("[ArrowDown]");
    expect(engine.volume).toBe(0.45);
    await userEvent.keyboard("[Escape]");
    await expect.element(subtitlesMenu).not.toBeInTheDocument();
  });

  // As when the press turns into a drag, or the release is lost to something
  // else: no click follows that could close the list.
  it.each(["pointercancel", "pointerup"])(
    "on a press that takes the focus and ends in %s without a click",
    async (end) => {
      await renderLoaded(1);
      await openList(1);
      const pick = rowButton(2, "Pick file").element() as HTMLElement;

      pick.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      pick.focus();
      await tick();
      await expect.element(encodingList(1)).toBeVisible();
      pick.dispatchEvent(new PointerEvent(end, { bubbles: true }));

      await expect.element(encodingList(1)).not.toBeInTheDocument();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );

  it("with the menu, and does not come back with it", async () => {
    await renderLoaded(1);
    await openList(1);

    await subtitlesButton.click();
    await expect.element(subtitlesMenu).not.toBeInTheDocument();
    await subtitlesButton.click();

    await expect.element(encodingButton(1)).toBeVisible();
    await expect.element(encodingList(1)).not.toBeInTheDocument();
  });

  // A browser whose window is not focused sends no event for the focus that the
  // unload moves, so the list cannot rely on one.
  it.each([
    [1, "is told", false],
    [2, "is told", false],
    [1, "is not told", true],
    [2, "is not told", true],
  ] as const)(
    "with its Track %i when it %s of the lost focus, and does not come back with the next file",
    async (track: TrackNumber, _how, silent) => {
      const harness = await renderLoaded(track);
      await openList(track);
      /** Keeps the event from every listener after this one. */
      const swallow = (event: Event) => event.stopImmediatePropagation();
      if (silent) addEventListener("focusout", swallow, { capture: true });

      harness.app.commands.run({ id: "sub.unload", args: { track } });

      await expect.element(rowButton(track, "Pick file")).toHaveFocus();
      removeEventListener("focusout", swallow, { capture: true });
      await harness.pickFile(track, srtFile("c.srt"));
      await expect.element(encodingButton(track)).toBeVisible();
      await expect.element(encodingList(track)).not.toBeInTheDocument();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );

  // As when the file dialog opens: see the same test of the menu.
  it("not when only the window loses the focus", async () => {
    await renderLoaded(1);
    await openList(1);
    const item = encodingItem(1, "Auto (UTF-8)").element();
    await expect.element(encodingItem(1, "Auto (UTF-8)")).toHaveFocus();

    item.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await tick();

    await expect.element(encodingList(1)).toBeVisible();
  });

  it("not on a click on the name of one of its groups", async () => {
    await renderLoaded(1);
    await openList(1);

    await encodingList(1).getByText("Unicode", { exact: true }).click();

    await expect.element(encodingList(1)).toBeVisible();
    await userEvent.keyboard("[ArrowDown]");
    await expect.element(encodingItem(1, "Auto (UTF-8)")).toHaveFocus();
  });
});
