// How a typed value of a setting of a track is applied in the desktop UI
// (PLAY-13, SUB-31, SUB-40).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

/** The `--error` of theme.css. */
const ERROR_COLOUR = "rgb(255, 143, 128)";

describe("Enter in the field", () => {
  it("applies the typed offset and shows it, with the focus on it", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("23.25[Enter]");

    const shown = valueButton(1, "Subtitle offset");
    await expect.element(shown).toHaveTextContent("+23.25 s");
    await expect.element(shown).toHaveFocus();
    await expect
      .element(valueField(1, "Subtitle offset"))
      .not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
    expect(read(harness.track(1).offsetMs)).toBe(23_250);
  });

  it("closes the field once, also when it is held", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("7[Enter>4/]");

    await expect.element(valueButton(1, "Subtitle offset")).toHaveFocus();
    expect(read(harness.track(1).offsetMs)).toBe(7_000);
  });

  it("does nothing while the browser composes a text", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("7");
    const field = valueField(1, "Subtitle offset");

    field.element().dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await tick();

    expect(field.elements()).toHaveLength(1);
    expect(read(harness.track(1).offsetMs)).toBe(0);
  });

  it("marks what is not a value and leaves it open, until it changes", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("1:75[Enter]");

    const field = valueField(1, "Subtitle offset");
    await expect.element(field).toHaveAttribute("aria-invalid", "true");
    await expect.element(field).toHaveValue("1:75");
    // The colour of errors, on the border and on the mark of the focus.
    const { borderColor, outlineColor } = getComputedStyle(field.element());
    expect([borderColor, outlineColor]).toEqual(Array(2).fill(ERROR_COLOUR));
    await expect.element(field).toHaveFocus();
    expect(read(harness.track(1).offsetMs)).toBe(0);

    await userEvent.keyboard("[Backspace]");

    await expect.element(field).not.toHaveAttribute("aria-invalid");
    await expect.element(field).toHaveValue("1:7");
  });

  it("leaves no mark on the field that opens next", async () => {
    await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("1:75[Enter][Escape]");

    await userEvent.keyboard("[Enter]");

    const field = valueField(1, "Subtitle offset");
    await expect.element(field).toHaveValue("+0.0");
    await expect.element(field).not.toHaveAttribute("aria-invalid");
  });
});

describe("leaving the field", () => {
  it("with Tab applies the typed offset", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("-4,5[Tab]");

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("-4.5 s");
    await expect
      .element(rowButton(1, "Increase subtitle offset"))
      .toHaveFocus();
    await expect
      .element(valueField(1, "Subtitle offset"))
      .not.toBeInTheDocument();
    expect(read(harness.track(1).offsetMs)).toBe(-4_500);
  });

  it("applies nothing when the text was not changed", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    // A change that does not come from the field.
    harness.app.commands.run({
      id: "sub.set-offset",
      args: { track: 1, ms: 700 },
    });

    await userEvent.keyboard("[Tab]");

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("+0.7 s");
  });

  it("brings the previous value back when the text is none", async () => {
    const harness = await renderMenuWithTracks();
    await rowButton(1, "Decrease subtitle offset").click();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("abc[Tab]");

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("-0.1 s");
    expect(read(harness.track(1).offsetMs)).toBe(-100);
  });

  it.each([
    [
      "a click on the video",
      () =>
        page.getByTestId("video-area").click({ position: { x: 10, y: 10 } }),
    ],
    ["a click on the Subtitles button", () => subtitlesButton.click()],
  ])("with %s applies the offset and closes the menu", async (_how, leave) => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("23.25");

    await leave();

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
    expect(read(harness.track(1).offsetMs)).toBe(23_250);
  });

  // A test cannot take the focus from the window, so it sends what the browser
  // sends then: the field stays the active element.
  it("is not what the window alone does", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("7");
    const field = valueField(1, "Subtitle offset");

    field
      .element()
      .dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await tick();

    expect(field.elements()).toHaveLength(1);
    expect(read(harness.track(1).offsetMs)).toBe(0);
  });
});
