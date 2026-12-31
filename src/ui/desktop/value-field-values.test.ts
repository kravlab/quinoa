// What a typed value of a setting of a track becomes in the desktop UI
// (PLAY-13, SUB-31, SUB-33, SUB-40).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { TRACKS } from "../../core/testing/tracks.ts";
import { rowButton, valueButton } from "../shared/testing/subtitles-menu.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

describe("a typed offset", () => {
  it.each(TRACKS)(
    "changes Track $track once and leaves Track $other",
    async ({ track, other }) => {
      const harness = await renderMenuWithTracks();
      const told: number[] = [];
      harness.track(track).offsetMs.subscribe((ms) => told.push(ms));
      await valueButton(track, "Subtitle offset").click();

      await userEvent.keyboard("23.25[Enter]");

      expect(told).toEqual([0, 23_250]);
      await expect
        .element(valueButton(track, "Subtitle offset"))
        .toHaveTextContent("+23.25 s");
      await expect
        .element(valueButton(other, "Subtitle offset"))
        .toHaveTextContent("+0.0 s");
      expect(read(harness.track(other).offsetMs)).toBe(0);
      expect(page.getByTestId("feedback").element().textContent.trim()).toBe(
        `Track ${track} offset +23.25 s`,
      );
    },
  );

  it.each([
    ["1:23.5", "+83.5 s", 83_500],
    ["-4,5", "-4.5 s", -4_500],
  ])("may be %s", async (typed, shown, ms) => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard(`${typed}[Enter]`);

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent(shown);
    expect(read(harness.track(1).offsetMs)).toBe(ms);
  });

  it("is what the key X steps from (SUB-33)", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("23.25[Enter][KeyX]");

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("+23.35 s");
    expect(read(harness.track(1).offsetMs)).toBe(23_350);
  });
});

describe("a typed font size", () => {
  it.each(TRACKS)(
    "is what the button of Track $track steps from, leaving Track $other",
    async ({ track, other }) => {
      const harness = await renderMenuWithTracks();
      const shown = valueButton(track, "Font size");
      await shown.click();

      await userEvent.keyboard("5.3[Enter]");

      await expect.element(shown).toHaveTextContent("5.3 %");
      expect(read(harness.track(track).fontSizePercent)).toBe(5.3);

      await rowButton(track, "Increase font size").click();

      await expect.element(shown).toHaveTextContent("5.8 %");
      await expect
        .element(valueButton(other, "Font size"))
        .toHaveTextContent("5.0 %");
      expect(read(harness.track(other).fontSizePercent)).toBe(5);
    },
  );

  it("beyond the range becomes the nearest end of it", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Font size").click();

    await userEvent.keyboard("15[Enter]");

    await expect
      .element(valueButton(1, "Font size"))
      .toHaveTextContent("10.0 %");
    expect(read(harness.track(1).fontSizePercent)).toBe(10);
  });
});
