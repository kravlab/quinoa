// How the shown value of a setting of a track turns into a text field in the
// desktop UI (PLAY-13, SUB-31, SUB-40).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { TRACKS } from "../../core/testing/tracks.ts";
import {
  rowButton,
  rowButtons,
  selectedIn,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

/** Each setting of each track, with the text that its field starts with. */
const CASES = TRACKS.flatMap(({ track }) => [
  { track, setting: "Subtitle offset", text: "+0.0" } as const,
  { track, setting: "Font size", text: "5.0" } as const,
]);

describe("Enter on a value that Tab has reached", () => {
  it("opens the field once, also when it is held", async () => {
    await renderMenuWithTracks();
    (rowButton(1, "Decrease subtitle offset").element() as HTMLElement).focus();
    await userEvent.keyboard("[Tab]");
    await expect.element(valueButton(1, "Subtitle offset")).toHaveFocus();

    await userEvent.keyboard("[Enter>4/]");

    await expect.element(valueField(1, "Subtitle offset")).toHaveFocus();
    expect(selectedIn(1, "Subtitle offset")).toBe("+0.0");
  });
});

describe("the open field of an offset", () => {
  it("has no buttons for the sign and the colon beside it", async () => {
    await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await expect.element(valueField(1, "Subtitle offset")).toBeVisible();

    expect(rowButtons(1)).not.toContain("Change sign");
    expect(rowButtons(1)).not.toContain("Insert colon");
  });
});

describe("a click on a value", () => {
  it.each(CASES)(
    "opens a field with the whole $setting of Track $track selected",
    async ({ track, setting, text }) => {
      await renderMenuWithTracks();

      await valueButton(track, setting).click();

      const field = valueField(track, setting);
      await expect.element(field).toHaveFocus();
      await expect.element(field).toHaveValue(text);
      expect(selectedIn(track, setting)).toBe(text);
      await expect.element(valueButton(track, setting)).not.toBeInTheDocument();
    },
  );
});
