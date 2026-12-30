// How the feedback message shares the window of the desktop UI: its place over
// the rest, what it leaves to the pointer, and its contrast (SUB-42, UI-11).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { srtFile } from "../../core/testing/srt-file.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { panelElement } from "../shared/testing/locators.ts";
import { textContrasts } from "../shared/testing/looks.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

/** The one message on the screen. */
const message = () => page.getByTestId("feedback").element() as HTMLElement;

/**
 * What the pointer would hit at the middle of the message, or `below` px under
 * its top edge.
 */
function hitAtTheMessage(below?: number): Element | null {
  const { x, y, width, height } = message().getBoundingClientRect();
  return document.elementFromPoint(x + width / 2, y + (below ?? height / 2));
}

/** The desktop UI with a video open and a file loaded as Track 1. */
async function renderOneTrack() {
  const harness = await renderPlayer(100_000);
  await harness.pickFile(1, srtFile("a.srt"));
  return harness;
}

describe("the feedback message", () => {
  it("is painted over the open menu and the panel in a small window", async () => {
    await page.viewport(320, 360);
    await renderOneTrack();
    await subtitlesButton.click();
    await userEvent.keyboard("[KeyX]");
    await expect.element(page.getByTestId("feedback")).toBeVisible();
    // Its top edge lies over the menu, its centre over the panel.
    const panel = panelElement().parentElement!;
    expect(subtitlesMenu.element().contains(hitAtTheMessage(2))).toBe(true);
    expect(panel.contains(hitAtTheMessage())).toBe(true);

    // Only what is painted on top can be hit, so it takes the pointer for this.
    message().style.pointerEvents = "auto";

    expect(hitAtTheMessage(2)).toBe(message());
    expect(hitAtTheMessage()).toBe(message());
  });

  it("takes no pointer or touch input (SUB-42)", async () => {
    await page.viewport(900, 500);
    await renderOneTrack();
    await userEvent.keyboard("[KeyX]");
    await expect.element(page.getByTestId("feedback")).toBeVisible();

    const area = page.getByTestId("video-area").element();

    expect(getComputedStyle(message()).pointerEvents).toBe("none");
    expect(hitAtTheMessage()).not.toBe(message());
    expect(area.contains(hitAtTheMessage())).toBe(true);
    // Nor does what holds it, over the whole video area.
    expect(document.elementFromPoint(10, 10)).not.toBe(message().parentElement);
  });

  it("is white on a dark ground that is easy to read (UI-11)", async () => {
    await renderOneTrack();
    await userEvent.keyboard("[KeyX]");
    await expect.element(page.getByTestId("feedback")).toBeVisible();

    const contrasts = textContrasts(message().parentElement!);

    expect(getComputedStyle(message()).color).toBe("rgb(255, 255, 255)");
    expect(Object.keys(contrasts)).toEqual(["Track 1 offset +0.1 s"]);
    expect(contrasts["Track 1 offset +0.1 s"]).toBeGreaterThanOrEqual(4.5);
  });

  it("is a status and no Notice (SUB-37)", async () => {
    const harness = await renderOneTrack();

    await userEvent.keyboard("[KeyX]");

    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent("Track 1 offset +0.1 s");
    expect(harness.notices).toEqual([]);
    await expect
      .element(page.getByRole("button", { name: "Close" }))
      .not.toBeInTheDocument();
  });

  // A region that comes with its text is often not announced.
  it("comes into a live region that was there before it", async () => {
    await renderOneTrack();
    const region = page
      .getByTestId("video-area")
      .element()
      .querySelector('[aria-live="polite"]');
    expect(region?.textContent.trim()).toBe("");

    await userEvent.keyboard("[KeyX]");

    await expect.element(page.getByTestId("feedback")).toBeVisible();
    expect(message().parentElement).toBe(region);
  });

  it("is not shown for loading a file or a reset at zero", async () => {
    const harness = await renderOneTrack();
    await harness.pickFile(2, srtFile("b.srt"));
    await harness.pickFile(1, srtFile("c.srt"));

    harness.app.commands.run({ id: "sub.offset-reset", args: { track: 1 } });
    await tick();

    expect(page.getByTestId("feedback").elements()).toEqual([]);
  });
});

describe("the feedback message with the panel hidden", () => {
  useFakeTime();

  it("is shown, and the panel stays hidden", async () => {
    const harness = await renderOneTrack();
    await harness.engine.play();
    await tick();
    await pass(3_000);
    expect(panelShown()).toBe(false);

    await userEvent.keyboard("[KeyX]");
    await tick();

    expect(message().textContent.trim()).toBe("Track 1 offset +0.1 s");
    expect(panelShown()).toBe(false);
    expect(read(harness.engine.playback).paused).toBe(false);
  });
});
