// The dark theme and its contrast (UI-11).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { srtFile } from "../../core/testing/srt-file.ts";
import { renderDesktop, renderPlayer } from "./testing/render-desktop.ts";
import {
  rowButton,
  subtitlesButton,
  subtitlesMenu,
} from "./testing/subtitles-menu.ts";

/** The red, green, blue and alpha of a computed colour, each from 0 to 1. */
function channels(color: string): number[] {
  const [red = 0, green = 0, blue = 0, alpha = 1] = (
    color.match(/[\d.]+/g) ?? []
  ).map(Number);
  return [red / 255, green / 255, blue / 255, alpha];
}

/** The relative luminance of WCAG 2.2. */
function luminance(color: string): number {
  const [red = 0, green = 0, blue = 0] = channels(color).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast ratio of WCAG 2.2, from 1 to 21. */
function contrast(one: string, other: string): number {
  const a = luminance(one);
  const b = luminance(other);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** The colour behind an element: its own, or that of what it lies on. */
function backgroundOf(element: Element): string {
  const { backgroundColor } = getComputedStyle(element);
  const alpha = channels(backgroundColor)[3];
  if (alpha === 1) return backgroundColor;
  if (alpha !== 0) throw new Error("A translucent background is not handled.");
  if (!element.parentElement) throw new Error("The page has no background.");
  return backgroundOf(element.parentElement);
}

/** The contrast of everything that holds text of its own, by that text. */
function textContrasts(): Record<string, number> {
  const elements = [...document.querySelectorAll("main *")].filter((element) =>
    [...element.childNodes].some(
      (node) => node instanceof Text && node.data.trim() !== "",
    ),
  );
  return Object.fromEntries(
    elements.map((element) => [
      element.textContent.trim(),
      contrast(getComputedStyle(element).color, backgroundOf(element)),
    ]),
  );
}

/** Demands the 4.5 of level AA for the text on the screen. */
function expectReadable(texts: string[]): void {
  const contrasts = textContrasts();
  expect(Object.keys(contrasts)).toEqual(expect.arrayContaining(texts));
  for (const [text, ratio] of Object.entries(contrasts)) {
    expect(ratio, text).toBeGreaterThanOrEqual(4.5);
  }
}

describe("the look", () => {
  it("is dark", async () => {
    await renderDesktop();

    expect(getComputedStyle(page.getByRole("main").element())).toMatchObject({
      backgroundColor: "rgb(0, 0, 0)",
      colorScheme: "dark",
    });
  });

  it("keeps the empty video area and its failure readable", async () => {
    const harness = await renderDesktop();
    harness.nextOpen({ reason: "unsupported" });
    await harness.open("a.mkv");
    await expect.element(page.getByRole("alert")).toBeVisible();

    expectReadable([
      "Quinoa",
      "Open file",
      "“a.mkv” cannot be opened: the browser does not support its format.",
    ]);
  });

  it("keeps the panel and the Notices readable", async () => {
    const harness = await renderDesktop();
    harness.app.reportUnexpectedError(new Error("bug"));
    await harness.open("a.mp4", "notes.txt");
    await expect.element(page.getByRole("status")).toBeVisible();

    expectReadable([
      "Open",
      "0:00 / 0:10",
      "This picked file was ignored: notes.txt",
      "Something went wrong.",
      "Reload",
    ]);
  });

  it("keeps the playback failure readable", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4");
    harness.engine.fail(new Error("decode"));
    await expect.element(page.getByRole("alert")).toBeVisible();

    expectReadable([
      "Playback of this video failed. Its file may be damaged or no longer readable.",
      "Retry",
      "Open file",
    ]);
  });

  it("shows which control has the keyboard focus", async () => {
    await renderDesktop();

    await userEvent.keyboard("{Tab}");

    const button = page.getByRole("button", { name: "Open file" }).element();
    expect(document.activeElement).toBe(button);
    const { outlineStyle, outlineColor } = getComputedStyle(button);
    expect(outlineStyle).toBe("solid");
    expect(contrast(outlineColor, "rgb(0, 0, 0)")).toBeGreaterThanOrEqual(3);
  });

  it("steps through the panel in the order of its controls", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4");
    await expect
      .element(page.getByRole("button", { name: "Play" }))
      .toBeVisible();
    const names: string[] = [];

    for (let step = 0; step < 11; step++) {
      await userEvent.keyboard("{Tab}");
      const focused = document.activeElement;
      names.push(
        focused?.getAttribute("aria-label") ??
          focused?.textContent.trim() ??
          "",
      );
    }

    expect(names).toEqual([
      "Play",
      "Stop",
      "Seek back 5 s",
      "Seek forward 5 s",
      "Playback position",
      "Mute",
      "Volume",
      "Speed: 1×",
      "Subtitles",
      "Enter fullscreen",
      "Open",
    ]);
  });

  it("keeps the Speed menu readable", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4");

    await page.getByRole("button", { name: /Speed/ }).click();
    await expect.element(page.getByRole("menu")).toBeVisible();

    expectReadable(["1×", "0.5×", "2×", "0:00 / 0:10", "Open"]);
  });

  it("keeps the Subtitles menu readable, and marks its states", async () => {
    const harness = await renderPlayer();
    await harness.pickFile(1, srtFile("a.srt"));
    harness.app.commands.run({
      id: "sub.set-font-size",
      args: { track: 1, percent: 2 },
    });
    harness.app.commands.run({
      id: "sub.toggle-visible",
      args: { track: 1 },
    });
    await harness.pickFile(2, srtFile("b.srt"));

    await subtitlesButton.click();
    await expect.element(subtitlesMenu).toBeVisible();

    expectReadable(["Track 1", "a.srt", "Show", "2.0 %", "Unload"]);
    /** How the button with this name of a row looks. */
    const look = (track: 1 | 2, name: string) => {
      const element = rowButton(track, name).element();
      const { color, backgroundColor, cursor } = getComputedStyle(element);
      return { color, backgroundColor, cursor };
    };
    // Pressed, for a track that is shown, stands out from not pressed.
    expect(look(2, "Show").backgroundColor).toBe("rgb(255, 216, 61)");
    expect(look(1, "Show").backgroundColor).not.toBe("rgb(255, 216, 61)");
    // At the end of the range it looks unusable, and is still to be seen.
    const unusable = look(1, "Decrease font size");
    const usable = look(2, "Decrease font size");
    expect(unusable.color).not.toBe(usable.color);
    expect(unusable.cursor).toBe("default");
    expect(usable.cursor).toBe("pointer");
    expect(
      contrast(unusable.color, unusable.backgroundColor),
    ).toBeGreaterThanOrEqual(3);
  });

  it("shows the keyboard focus on the time slider too", async () => {
    const harness = await renderDesktop();
    await harness.open("a.mp4");
    const slider = page.getByRole("slider", { name: "Playback position" });
    await expect.element(slider).toBeVisible();

    // The play button, Stop and the two seek buttons come first.
    await userEvent.keyboard("{Tab}{Tab}{Tab}{Tab}{Tab}");

    expect(document.activeElement).toBe(slider.element());
    const { outlineStyle, outlineColor, outlineWidth, outlineOffset } =
      getComputedStyle(slider.element());
    expect({ outlineStyle, outlineWidth, outlineOffset }).toEqual({
      outlineStyle: "solid",
      outlineWidth: "2px",
      outlineOffset: "2px",
    });
    expect(contrast(outlineColor, "rgb(0, 0, 0)")).toBeGreaterThanOrEqual(3);
  });
});

describe("the sliders", () => {
  /** The computed styles that both sliders take from one place. */
  const sharedStyles = (slider: Element) => {
    const { height, margin, accentColor, cursor } = getComputedStyle(slider);
    return { height, margin, accentColor, cursor };
  };

  it.each(["Playback position", "Volume"])(
    "draws the %s slider in the accent, with round corners when focused",
    async (name) => {
      await renderPlayer();
      const slider = page.getByRole("slider", { name }).element();

      expect(sharedStyles(slider)).toEqual({
        height: "24px",
        margin: "0px",
        accentColor: "rgb(255, 216, 61)",
        cursor: "pointer",
      });
      (slider as HTMLElement).focus();
      expect(slider.matches(":focus-visible")).toBe(true);
      expect(getComputedStyle(slider).borderRadius).toBe("6px");
    },
  );

  it("shows that the time slider cannot be used without a duration", async () => {
    await renderPlayer(null);
    const slider = page.getByRole("slider", { name: "Playback position" });

    expect(getComputedStyle(slider.element()).cursor).toBe("default");
  });
});

describe("the size of each slider", () => {
  it("lets the time slider take the rest of the row", async () => {
    await renderPlayer();
    const slider = page.getByRole("slider", { name: "Playback position" });

    expect(getComputedStyle(slider.element())).toMatchObject({
      flex: "1 1 128px",
      minWidth: "0px",
    });
  });

  it("keeps the volume slider short", async () => {
    await renderPlayer();
    const slider = page.getByRole("slider", { name: "Volume" });

    expect(getComputedStyle(slider.element())).toMatchObject({
      flex: "0 0 auto",
      width: "96px",
    });
  });
});
