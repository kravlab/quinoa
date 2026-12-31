// A press on another control of the Subtitles menu while a value is typed in the
// desktop UI: it applies the typed text first and then does its own (PLAY-13).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  rowButton,
  subtitlesMenu,
  trackRow,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

describe("a step button pressed while an offset is typed", () => {
  it("takes one step from the typed offset and has the focus", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("23.25");

    await userEvent.click(rowButton(1, "Increase subtitle offset"));

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("+23.35 s");
    expect(read(harness.track(1).offsetMs)).toBe(23_350);
    await expect
      .element(rowButton(1, "Increase subtitle offset"))
      .toHaveFocus();
    await expect.element(subtitlesMenu).toBeVisible();
  });

  it("takes one step from the value before, if the text is none", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("1:75:00:00");

    await userEvent.click(rowButton(1, "Decrease subtitle offset"));

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("-0.1 s");
    expect(read(harness.track(1).offsetMs)).toBe(-100);
  });
});

describe("Reset offset pressed while an offset is typed", () => {
  it("takes the offset to zero", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("23.25");

    // By force: it is marked unusable, as the applied offset is still zero.
    await userEvent.click(rowButton(1, "Reset offset"), { force: true });

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("+0.0 s");
    expect(read(harness.track(1).offsetMs)).toBe(0);
    await expect.element(rowButton(1, "Reset offset")).toHaveFocus();
    await expect.element(subtitlesMenu).toBeVisible();
  });
});

describe("something else of the menu pressed while a value is typed", () => {
  it("applies the value and gets the focus, for a button of the other track", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Font size").click();
    await userEvent.keyboard("7.3");

    await userEvent.click(rowButton(2, "Increase subtitle offset"));

    await expect
      .element(valueButton(1, "Font size"))
      .toHaveTextContent("7.3 %");
    await expect
      .element(rowButton(2, "Increase subtitle offset"))
      .toHaveFocus();
    expect(read(harness.track(2).offsetMs)).toBe(100);
    expect(read(harness.track(2).fontSizePercent)).toBe(5);
  });

  it("applies the value and opens the field of another value", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(2, "Subtitle offset").click();
    await userEvent.keyboard("1:02:03");

    await userEvent.click(valueButton(2, "Font size"));

    await expect.element(valueField(2, "Font size")).toHaveFocus();
    await expect
      .element(valueButton(2, "Subtitle offset"))
      .toHaveTextContent("+3723.0 s");
    expect(read(harness.track(2).offsetMs)).toBe(3_723_000);
    // The menu knows of the new field: a press beside it hits too.
    await userEvent.keyboard("6");
    await userEvent.click(rowButton(2, "Increase font size"));
    expect(read(harness.track(2).fontSizePercent)).toBe(6.5);
  });

  it("applies the value and keeps the menu, for a text", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("7");

    await userEvent.click(trackRow(2).getByText("two.srt", { exact: true }));

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("+7.0 s");
    expect(read(harness.track(1).offsetMs)).toBe(7_000);
    await expect.element(subtitlesMenu).toBeVisible();
  });

  it("leaves the field open, for the unit beside it", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    await userEvent.keyboard("7");

    await userEvent.click(trackRow(1).getByText("s", { exact: true }));

    await expect.element(valueField(1, "Subtitle offset")).toHaveFocus();
    expect(read(harness.track(1).offsetMs)).toBe(0);
  });
});
