// Watching a video in the desktop UI: its picture, the control panel and Space.
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { renderDesktop } from "./testing/render-desktop.ts";

/** The desktop UI with a video of 10 s open. */
async function renderPlayer(): Promise<AppHarness> {
  const harness = await renderDesktop();
  await harness.open("a.mp4");
  return harness;
}

/** Where the engine of the open video shows its picture. */
function pictureOf({ engine }: AppHarness): HTMLElement {
  const { container } = engine;
  if (!(container instanceof HTMLElement)) {
    throw new Error("The engine is shown nowhere.");
  }
  return container;
}

describe("the picture", () => {
  it("is in the video area once a video is open (ARCH-10)", async () => {
    const harness = await renderDesktop();

    await harness.open("a.mp4");

    await expect
      .element(page.getByRole("main"))
      .toContainElement(pictureOf(harness));
    await expect
      .element(page.getByRole("button", { name: "Open file" }))
      .not.toBeInTheDocument();
  });

  it("changes to the video opened next, which leaves only that one", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4");
    const [first] = harness.engines;

    await harness.open("b.mp4");

    await expect
      .element(page.getByRole("main"))
      .toContainElement(pictureOf(harness));
    expect(harness.engine).not.toBe(first);
    expect(first?.container).toBeNull();
  });
});

describe("the play/pause button", () => {
  it("plays the open video, then pauses it", async () => {
    const { engine } = await renderPlayer();

    await page.getByRole("button", { name: "Play" }).click();
    expect(read(engine.playback).paused).toBe(false);

    await page.getByRole("button", { name: "Pause" }).click();
    expect(read(engine.playback).paused).toBe(true);
    await expect
      .element(page.getByRole("button", { name: "Play" }))
      .toBeVisible();
  });

  it("follows the video opened next", async () => {
    const harness = await renderPlayer();
    harness.engine.play();
    await expect
      .element(page.getByRole("button", { name: "Pause" }))
      .toBeVisible();

    await harness.open("b.mp4");

    await expect
      .element(page.getByRole("button", { name: "Play" }))
      .toBeVisible();
  });
});

describe("the Open button of the panel", () => {
  it("lets the user open another file (UI-9)", async () => {
    const { fileAccess } = await renderPlayer();
    fileAccess.nextPick("cancelled");

    await page.getByRole("button", { name: "Open", exact: true }).click();

    expect(fileAccess.dialogsShown).toBe(2);
  });
});

describe("Space", () => {
  it("plays the open video, then pauses it (Appendix B)", async () => {
    const { engine } = await renderPlayer();

    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(false);

    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(true);
  });

  it("does not press the focused button as well", async () => {
    const { engine, fileAccess } = await renderPlayer();
    await page.getByRole("button", { name: "Play" }).click();

    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(true);

    page.getByRole("button", { name: "Open", exact: true }).element().focus();
    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(false);
    expect(fileAccess.dialogsShown).toBe(1);
  });

  it("does nothing more while it is held, also on a focused button", async () => {
    const { engine } = await renderPlayer();
    page.getByRole("button", { name: "Play" }).element().focus();

    // Down three times, of which the last two are repeats, then up.
    await userEvent.keyboard("[Space>3/]");

    expect(read(engine.playback).paused).toBe(false);
  });

  it("plays and pauses also from the focused time slider", async () => {
    const { engine } = await renderPlayer();
    page.getByRole("slider").element().focus();

    await userEvent.keyboard("[Space]");

    expect(read(engine.playback)).toMatchObject({ paused: false, timeMs: 0 });
  });

  it("belongs to the focused button while no video is open", async () => {
    const { fileAccess } = await renderDesktop();
    fileAccess.nextPick("cancelled");
    page.getByRole("button", { name: "Open file" }).element().focus();

    await userEvent.keyboard("[Space]");

    expect(fileAccess.dialogsShown).toBe(1);
  });
});
