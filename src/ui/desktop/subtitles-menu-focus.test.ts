// The keys and the focus of the Subtitles menu of the desktop UI, and what
// closes it (PLAY-25, PLAY-27).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import { renderPlayer } from "./testing/render-desktop.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
} from "./testing/subtitles-menu.ts";

/** The desktop UI with a video open and the Subtitles menu on the screen. */
async function renderMenu() {
  const harness = await renderPlayer();
  await subtitlesButton.click();
  await expect.element(subtitlesMenu).toBeVisible();
  return harness;
}

describe("the Subtitles menu that opens", () => {
  it("has the focus, on its first control", async () => {
    await renderMenu();

    await expect.element(rowButton(1, "Pick file")).toHaveFocus();
  });
});

describe("Esc with the Subtitles menu open", () => {
  it("closes only the menu, and gives the focus to its button", async () => {
    const { fullscreen } = await renderPlayer();
    await userEvent.keyboard("[KeyF]");
    await subtitlesButton.click();
    await expect.element(rowButton(1, "Pick file")).toHaveFocus();

    await userEvent.keyboard("[Escape]");

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
    await expect.element(subtitlesButton).toHaveFocus();
    expect(read(fullscreen.active)).toBe(true);

    // With the menu closed the next Esc is the app's again.
    await userEvent.keyboard("[Escape]");
    expect(read(fullscreen.active)).toBe(false);
  });
});

describe("the Subtitles menu closes", () => {
  it("on a click outside of it", async () => {
    await renderMenu();

    await page.getByTestId("video-area").click({ position: { x: 10, y: 10 } });

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
    await expect
      .element(subtitlesButton)
      .toHaveAttribute("aria-expanded", "false");
  });

  it("when the focus moves on past its last control", async () => {
    await renderMenu();
    // To Pick file of Track 2, which is the last one.
    await userEvent.keyboard("{Tab}");
    await expect.element(rowButton(2, "Pick file")).toHaveFocus();
    await expect.element(subtitlesMenu).toBeVisible();

    await userEvent.keyboard("{Tab}");

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
  });

  it("on a click on its button, and stays closed", async () => {
    await renderMenu();

    await subtitlesButton.click();

    await expect.element(subtitlesButton).toHaveFocus();
    await expect.element(subtitlesMenu).not.toBeInTheDocument();
  });
});

describe("the Subtitles menu stays open", () => {
  it("on a click on a part of it that takes no focus", async () => {
    await renderMenu();

    await subtitlesMenu.getByText("Track 2", { exact: true }).click();

    await expect.element(subtitlesMenu).toBeVisible();
  });

  // As when the file dialog opens. A test cannot take the focus from the window,
  // so it sends what the browser sends then: the element is told that it lost
  // the focus, and stays the active one.
  it("when only the window loses the focus", async () => {
    await renderMenu();
    const pick = rowButton(1, "Pick file").element();
    await expect.element(rowButton(1, "Pick file")).toHaveFocus();

    pick.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await tick();

    expect(document.activeElement).toBe(pick);
    await expect.element(subtitlesMenu).toBeVisible();
  });
});

describe("the other keys with the focus in the Subtitles menu", () => {
  it("play, pause and set the volume as elsewhere (PLAY-27)", async () => {
    const { app, engine } = await renderMenu();
    app.commands.run({ id: "play.set-volume", args: { volume: 0.5 } });
    await expect.element(rowButton(1, "Pick file")).toHaveFocus();

    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(false);
    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(true);
    await userEvent.keyboard("[ArrowDown]");
    expect(engine.volume).toBe(0.45);
    await userEvent.keyboard("[ArrowUp][ArrowUp]");
    expect(engine.volume).toBe(0.55);

    await expect.element(subtitlesMenu).toBeVisible();
    await expect.element(rowButton(1, "Pick file")).toHaveFocus();
  });
});

describe("a track unloaded from elsewhere", () => {
  it.each([1, 2] as const)(
    "gives the focus in the row of Track %i to Pick file",
    async (track) => {
      const harness = await renderMenu();
      await harness.pickFile(track, srtFile("a.srt"));
      const smaller = rowButton(track, "Decrease font size");
      await expect.element(smaller).toBeVisible();
      (smaller.element() as HTMLElement).focus();

      // As the Unload of a Notice does, but without taking the focus.
      harness.app.commands.run({ id: "sub.unload", args: { track } });

      await expect.element(rowButton(track, "Pick file")).toHaveFocus();
      await expect.element(subtitlesMenu).toBeVisible();
    },
  );
});
