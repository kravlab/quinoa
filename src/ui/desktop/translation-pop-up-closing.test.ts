// What closes the Translation pop-up of the desktop UI, and what does not
// (POP-8, POP-17, PLAY-16).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { FakeTranslationSource } from "../../core/testing/fake-translation-source.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import { button } from "../shared/testing/locators.ts";
import {
  clickText,
  connected,
  popUp,
  popUpBox,
  popUpButton,
  popUpWord,
  tab,
} from "../shared/testing/translation-pop-up.ts";
import { at } from "../shared/testing/words.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

/** The desktop UI whose pop-up a click on "panic" opened while the video played. */
async function renderOpened(...given: Parameters<typeof renderWithCues>) {
  const harness = await renderWithCues(...given);
  await harness.engine.play();
  await clickText("panic");
  await expect.element(popUpWord).toHaveTextContent("panic");
  expect(read(harness.engine.playback).paused).toBe(true);
  return harness;
}

describe("the close button", () => {
  it("closes the pop-up, and the video plays on", async () => {
    const { engine } = await renderOpened();

    await popUpButton("Close").click();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback).paused).toBe(false);
  });
});

describe("a press inside the pop-up", () => {
  // The browser reports the click on what holds both ends of the drag.
  it("does not close it when it ends outside, as selecting its text may", async () => {
    await renderOpened();
    let clicks = 0;
    /** Counts the clicks that reach the window, so the test knows of the drag's. */
    const count = () => (clicks += 1);
    window.addEventListener("click", count);

    await userEvent.dragAndDrop(
      popUp.getByText("No dictionary is connected"),
      page.getByTestId("video-area"),
      { targetPosition: { x: 20, y: 20 } },
    );

    window.removeEventListener("click", count);
    expect(clicks).toBe(1);
    await tick();
    expect(popUp.elements()).toHaveLength(1);
  });

  it("does not keep it open for a later click of the keyboard outside", async () => {
    const { engine } = await renderOpened();
    await popUpWord.click();
    expect(popUp.elements()).toHaveLength(1);
    button("Mute").element().focus();

    await userEvent.keyboard("{Enter}");

    await expect.element(popUp).not.toBeInTheDocument();
    expect(engine.muted).toBe(true);
  });
});

describe("a click outside the pop-up", () => {
  it("closes it when it is on the picture, and the video plays on", async () => {
    const { engine } = await renderOpened();

    await userEvent.click(page.getByTestId("video-area"), at({ x: 20, y: 20 }));

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback).paused).toBe(false);
  });

  it("closes it when it is on a Notice", async () => {
    const harness = await renderOpened();
    harness.app.reportUnexpectedError(new Error("bug"));

    await page.getByText("Something went wrong.").click();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(harness.notices).toHaveLength(1);
  });

  it("closes it when it is on the playback failure, which stays paused", async () => {
    const { engine } = await renderOpened();
    engine.fail(new Error("decode"));

    // At its corner, which the pop-up does not cover.
    await page.getByRole("alert").click({ position: { x: 8, y: 8 } });

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback).paused).toBe(true);
  });
});

describe("a click on a control of the panel", () => {
  it("runs its command, and then closes the pop-up", async () => {
    const { engine } = await renderOpened();

    await button("Mute").click();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(engine.muted).toBe(true);
    expect(read(engine.playback).paused).toBe(false);
  });

  // Closing the pop-up first would play the video on, and the command would
  // then pause it, or seek in a playing video.
  it.each([
    ["Play", { paused: false, timeMs: 2_000 }],
    ["Seek forward 5 s", { paused: true, timeMs: 7_000 }],
  ])("changes nothing after %s, which closes it itself", async (name, left) => {
    const { engine } = await renderOpened();

    await button(name).click();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback)).toMatchObject(left);
  });
});

describe("what leaves the pop-up open", () => {
  it("is a click inside it", async () => {
    await renderOpened();

    await popUpWord.click();
    await popUp.getByText("No dictionary is connected").click();

    await tick();
    expect(popUp.elements()).toHaveLength(1);
  });

  it("is a click of the keyboard inside it", async () => {
    const dictionary = new FakeTranslationSource({ name: "English" });
    await renderOpened({}, connected(dictionary));
    tab("English").element().focus();

    await userEvent.keyboard("{Enter}");

    await tick();
    expect(popUp.elements()).toHaveLength(1);
  });

  it("is a click on another Word, which it moves to", async () => {
    const { engine } = await renderOpened();

    await clickText("Keine", 2);

    await expect.element(popUpWord).toHaveTextContent("Keine");
    expect(popUpBox().top).toBeGreaterThanOrEqual(cuesOf(2).bottom());
    expect(read(engine.playback).paused).toBe(true);
  });
});

describe("the keyboard after the pop-up has closed", () => {
  it.each([
    ["Esc", () => userEvent.keyboard("{Escape}")],
    ["the close button", () => popUpButton("Close").click()],
  ])("goes on with its commands, closed with %s", async (_how, close) => {
    const { engine, fullscreen } = await renderOpened();
    await fullscreen.enter();

    await close();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(fullscreen.active)).toBe(true);
    expect(read(engine.playback).paused).toBe(false);

    await userEvent.keyboard("[Space]");
    expect(read(engine.playback).paused).toBe(true);
    await userEvent.keyboard("[KeyM]");
    expect(engine.muted).toBe(true);
    await userEvent.keyboard("[Escape]");
    expect(read(fullscreen.active)).toBe(false);
    expect(popUp.elements()).toEqual([]);
  });

  it("was not taken by its opening", async () => {
    await renderWithCues();

    await clickText("panic");

    await expect.element(popUp).toBeVisible();
    expect(popUp.element().contains(document.activeElement)).toBe(false);
  });
});
