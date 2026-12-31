// Typing the Subtitle offset and the font size of a track in the mobile UI
// (PLAY-13, SUB-31, SUB-40).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import {
  rowButton,
  rowButtons,
  selectedIn,
  subtitlesButton,
  subtitlesMenu,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import { systemBack } from "./testing/back.ts";
import { renderPlayerWithTracks } from "./testing/render-mobile.ts";

/** The mobile UI with a file loaded as each track and the menu open. */
async function renderMenu() {
  const harness = await renderPlayerWithTracks();
  await subtitlesButton.click();
  return harness;
}

describe("a tap on a value", () => {
  it.each([
    ["Subtitle offset", "+0.0"],
    ["Font size", "5.0"],
  ] as const)(
    "opens the field of the %s, with a numeric keyboard",
    async (setting, text) => {
      await renderMenu();

      await userEvent.click(valueButton(1, setting));

      const field = valueField(1, setting);
      await expect.element(field).toHaveFocus();
      expect(selectedIn(1, setting)).toBe(text);
      await expect.element(field).toHaveAttribute("inputmode", "decimal");
    },
  );
});

describe("the Change sign button", () => {
  it("leaves the digits selected, so that they can be typed over", async () => {
    await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));

    await userEvent.click(rowButton(1, "Change sign"));

    const field = valueField(1, "Subtitle offset");
    await expect.element(field).toHaveValue("-0.0");
    await expect.element(field).toHaveFocus();
    expect(selectedIn(1, "Subtitle offset")).toBe("0.0");
    await userEvent.keyboard("4");
    await expect.element(field).toHaveValue("-4");
  });

  it.each([
    ["23", "-23"],
    ["-4,5", "+4,5"],
    ["+7", "-7"],
  ])("turns %s into %s", async (typed, turned) => {
    await renderMenu();
    await userEvent.click(valueButton(2, "Subtitle offset"));
    await userEvent.keyboard(typed);

    await userEvent.click(rowButton(2, "Change sign"));

    await expect.element(valueField(2, "Subtitle offset")).toHaveValue(turned);
    // The cursor is still behind the last digit.
    await userEvent.keyboard("0");
    await expect
      .element(valueField(2, "Subtitle offset"))
      .toHaveValue(`${turned}0`);
  });
});

describe("the Insert colon button", () => {
  it("puts the colon in for what is selected", async () => {
    await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));

    await userEvent.click(rowButton(1, "Insert colon"));

    await expect.element(valueField(1, "Subtitle offset")).toHaveValue(":");
  });

  it("puts the colon in at the cursor, which stays behind it", async () => {
    const harness = await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));
    await userEvent.keyboard("13[ArrowLeft]");

    await userEvent.click(rowButton(1, "Insert colon"));

    const field = valueField(1, "Subtitle offset");
    await expect.element(field).toHaveValue("1:3");
    await expect.element(field).toHaveFocus();
    await userEvent.keyboard("2");
    await expect.element(field).toHaveValue("1:23");
    await userEvent.keyboard("[Enter]");
    await expect.element(field).not.toBeInTheDocument();
    expect(read(harness.track(1).offsetMs)).toBe(83_000);
  });
});

describe("the field of the font size", () => {
  it("has neither button", async () => {
    await renderMenu();
    await userEvent.click(valueButton(1, "Font size"));
    await expect.element(valueField(1, "Font size")).toBeVisible();

    expect(rowButtons(1)).not.toContain("Change sign");
    expect(rowButtons(1)).not.toContain("Insert colon");
  });
});

describe("a typed value", () => {
  it("is applied by Enter", async () => {
    const harness = await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));

    // Space plays and pauses in the desktop UI only, but is typed in neither.
    await userEvent.keyboard("23.[Space]25[Enter]");

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("+23.25 s");
    expect(read(harness.track(1).offsetMs)).toBe(23_250);
  });

  it("is applied by a tap on another button, which then does its own", async () => {
    const harness = await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));
    await userEvent.keyboard("23.25");

    await userEvent.click(rowButton(1, "Increase subtitle offset"));

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("+23.35 s");
    expect(read(harness.track(1).offsetMs)).toBe(23_350);
  });

  it("is applied by a tap on the video, which closes the menu", async () => {
    const harness = await renderMenu();
    await userEvent.click(valueButton(1, "Font size"));
    await userEvent.keyboard("5.3");

    await userEvent.click(page.getByTestId("video-area"), {
      position: { x: 5, y: 5 },
    });

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
    expect(read(harness.track(1).fontSizePercent)).toBe(5.3);
  });

  it("is applied by Back, which closes the menu (UI-12)", async () => {
    const harness = await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));
    await userEvent.keyboard("23.25");

    await systemBack();

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
    await expect.element(subtitlesButton).toHaveFocus();
    expect(read(harness.track(1).offsetMs)).toBe(23_250);
  });
});

describe("a text that is not a value", () => {
  it("stays in the open field after Enter, marked as wrong", async () => {
    const harness = await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));

    await userEvent.keyboard("1:75[Enter]");

    const field = valueField(1, "Subtitle offset");
    await expect.element(field).toHaveAttribute("aria-invalid", "true");
    await expect.element(field).toHaveValue("1:75");
    await expect.element(field).toHaveFocus();
    expect(read(harness.track(1).offsetMs)).toBe(0);
  });

  it("brings the previous value back when the field is left", async () => {
    const harness = await renderMenu();
    await userEvent.click(rowButton(1, "Decrease subtitle offset"));
    await userEvent.click(valueButton(1, "Subtitle offset"));
    await userEvent.keyboard("abc");

    await userEvent.click(rowButton(1, "Show"));

    await expect
      .element(valueButton(1, "Subtitle offset"))
      .toHaveTextContent("-0.1 s");
    await expect
      .element(valueField(1, "Subtitle offset"))
      .not.toBeInTheDocument();
    expect(read(harness.track(1).offsetMs)).toBe(-100);
  });
});

describe("the buttons beside the field, used with a keyboard", () => {
  it("do not leave the field, and Esc on them closes only that", async () => {
    const harness = await renderMenu();
    await userEvent.click(valueButton(1, "Subtitle offset"));
    await userEvent.keyboard("7[Tab]");
    await expect.element(rowButton(1, "Insert colon")).toHaveFocus();

    await userEvent.keyboard("[Enter]");

    await expect.element(valueField(1, "Subtitle offset")).toHaveValue("7:");
    expect(read(harness.track(1).offsetMs)).toBe(0);

    await userEvent.keyboard("[Escape]");

    await expect.element(valueButton(1, "Subtitle offset")).toHaveFocus();
    await expect.element(subtitlesMenu).toBeVisible();
  });
});

describe("the panel and the menu during playback", () => {
  useFakeTime();

  it("stay while the field is open, and 3 s longer (PLAY-10)", async () => {
    const { engine } = await renderPlayerWithTracks({ durationMs: 100_000 });
    await engine.play();
    await tick();
    await subtitlesButton.click();
    await userEvent.click(valueButton(1, "Subtitle offset"));

    await pass(60_000);
    expect(panelShown()).toBe(true);
    expect(valueField(1, "Subtitle offset").elements()).toHaveLength(1);

    await userEvent.keyboard("[Enter]");
    await pass(2_999);
    expect(subtitlesMenu.elements()).toHaveLength(1);
    await pass(1);
    expect(panelShown()).toBe(false);
  });
});
