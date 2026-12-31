// What the keys do while a value of a setting is typed in the desktop UI
// (PLAY-13, PLAY-15, PLAY-27).
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  subtitlesMenu,
  valueButton,
  valueField,
} from "../shared/testing/subtitles-menu.ts";
import { renderMenuWithTracks } from "./testing/render-menu.ts";

describe("Esc in the field", () => {
  it("drops the typed text, and closes neither the menu nor fullscreen", async () => {
    const harness = await renderMenuWithTracks();
    await userEvent.keyboard("[KeyF]");
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("23.25[Escape]");

    await expect.element(valueButton(1, "Subtitle offset")).toHaveFocus();
    await expect
      .element(valueField(1, "Subtitle offset"))
      .not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
    expect(read(harness.fullscreen.active)).toBe(true);
    expect(read(harness.track(1).offsetMs)).toBe(0);
  });

  // The repeats of the key go to the shown value, which has the focus by then.
  it("closes only the field, also when it is held", async () => {
    await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("[Escape>3/]");

    await expect
      .element(valueField(1, "Subtitle offset"))
      .not.toBeInTheDocument();
    await expect.element(subtitlesMenu).toBeVisible();
    await expect.element(valueButton(1, "Subtitle offset")).toHaveFocus();

    await userEvent.keyboard("[Escape]");

    await expect.element(subtitlesMenu).not.toBeInTheDocument();
  });
});

describe("Space in the field", () => {
  it("plays and pauses the video, and types nothing", async () => {
    const { engine } = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("2[Space]");

    expect(read(engine.playback).paused).toBe(false);
    await expect.element(valueField(1, "Subtitle offset")).toHaveValue("2");
    await userEvent.keyboard("[Space]3");

    expect(read(engine.playback).paused).toBe(true);
    await expect.element(valueField(1, "Subtitle offset")).toHaveValue("23");
  });
});

describe("the keys of the player in the field", () => {
  it("go to the field and do nothing else", async () => {
    const harness = await renderMenuWithTracks();
    const { app, engine, fullscreen } = harness;
    app.commands.run({ id: "play.set-volume", args: { volume: 0.5 } });
    app.commands.run({ id: "play.seek-to", args: { ms: 5_000 } });
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("12zfm[Backspace][ArrowUp][ArrowLeft]x");

    // The cursor has gone one to the left.
    await expect.element(valueField(1, "Subtitle offset")).toHaveValue("12zxf");
    expect(read(harness.track(1).visible)).toBe(true);
    expect(read(harness.track(2).visible)).toBe(true);
    expect(read(harness.track(1).offsetMs)).toBe(0);
    expect(read(fullscreen.active)).toBe(false);
    expect(read(engine.playback).timeMs).toBe(5_000);
    expect(engine.volume).toBe(0.5);
  });
});

describe("Up and Down in the field", () => {
  it("take the typed offset one step up and down, without applying it", async () => {
    const harness = await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();
    const field = valueField(1, "Subtitle offset");

    await userEvent.keyboard("1:23.5[ArrowUp]");
    await expect.element(field).toHaveValue("+83.6");
    await userEvent.keyboard("[ArrowDown][ArrowDown]");

    await expect.element(field).toHaveValue("+83.4");
    expect(read(harness.track(1).offsetMs)).toBe(0);
    await userEvent.keyboard("[Enter]");
    expect(read(harness.track(1).offsetMs)).toBe(83_400);
  });

  it("keep a typed font size within its range", async () => {
    await renderMenuWithTracks();
    await valueButton(2, "Font size").click();
    const field = valueField(2, "Font size");

    await userEvent.keyboard("5,3[ArrowUp]");
    await expect.element(field).toHaveValue("5.8");
    await userEvent.keyboard("{Control>}a{/Control}9.8[ArrowUp]");
    await expect.element(field).toHaveValue("10.0");
    await userEvent.keyboard("{Control>}a{/Control}2.1[ArrowDown]");

    await expect.element(field).toHaveValue("2.0");
  });

  // Applied, such a size becomes the nearest one of the range.
  it.each([
    ["12", "[ArrowDown]", "9.5"],
    ["12", "[ArrowUp]", "10.0"],
    ["1", "[ArrowUp]", "2.5"],
    ["1", "[ArrowDown]", "2.0"],
  ])(
    "step the typed font size %s, outside the range, with %s to %s",
    async (typed, key, stepped) => {
      await renderMenuWithTracks();
      await valueButton(1, "Font size").click();

      await userEvent.keyboard(`${typed}${key}`);

      await expect.element(valueField(1, "Font size")).toHaveValue(stepped);
    },
  );

  it("do nothing to a text that is not a value", async () => {
    await renderMenuWithTracks();
    await valueButton(1, "Subtitle offset").click();

    await userEvent.keyboard("1:75[ArrowUp][ArrowDown]");

    await expect.element(valueField(1, "Subtitle offset")).toHaveValue("1:75");
  });
});
