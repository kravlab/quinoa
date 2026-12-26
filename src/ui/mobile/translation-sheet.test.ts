// The Translation pop-up of the mobile UI: what a tap on a Word shows, and what
// closes it besides a swipe (POP-8, POP-9, POP-18, POP-19, UI-12).
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import {
  clickText,
  popUp,
  popUpButton,
  popUpWord,
} from "../shared/testing/translation-pop-up.ts";
import { systemBack, watchBelow } from "./testing/back.ts";
import { tapAt } from "./testing/real-finger.ts";
import {
  openSheet,
  renderLongArticle,
  renderSheet,
  renderWithCues,
} from "./testing/sheet.ts";

/** The text of every highlighted Word. */
const highlighted = () =>
  [...document.querySelectorAll(".word.clicked")].map((word) =>
    word.textContent.trim(),
  );

/** A tap beside every control and Word: on the video, at its top left. */
const tapVideo = () =>
  userEvent.click(page.getByTestId("video-area"), {
    position: { x: 5, y: 5 },
  });

describe("a tap on another Word while the sheet is open", () => {
  it.each([
    [1, "Don't"],
    [2, "Panik"],
  ] as const)("of Track %i shows that Word", async (track, word) => {
    const { engine } = await renderLongArticle({ playing: true });
    expect(highlighted()).toEqual(["panic"]);

    await clickText(word, track);

    await expect.element(popUpWord).toHaveTextContent(word);
    expect(highlighted()).toEqual([word]);
    expect(read(engine.playback).paused).toBe(true);
  });
});

describe("a finger on a Word right above the sheet", () => {
  // The browser gives a tap to what it holds for the target near the finger, and
  // it counts the sheet, which can take the focus, as one.
  it("opens that Word, not the sheet beside it (POP-18)", async () => {
    await renderLongArticle();
    const word = page.getByTestId("track-1").getByText("Don't").element();
    const { x, y, width, height } = word.getBoundingClientRect();

    await tapAt({ x: x + width / 2, y: y + height / 2 });

    await expect.element(popUpWord).toHaveTextContent("Don't");
  });
});

describe("what closes the sheet, and plays the video on", () => {
  it.each([
    ["a tap on the video", tapVideo],
    ["its close button", () => popUpButton("Close").click()],
    ["Back", systemBack],
  ])("is %s", async (_what, close) => {
    const { engine } = await renderSheet({ playing: true });
    expect(read(engine.playback).paused).toBe(true);

    await close();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback).paused).toBe(false);
  });

  it("is a tap on a Notice, which stays", async () => {
    const harness = await renderSheet();
    harness.app.reportUnexpectedError(new Error("bug"));

    await page.getByText("Something went wrong.").click();

    await expect.element(popUp).not.toBeInTheDocument();
    expect(harness.notices).toHaveLength(1);
  });
});

describe("Back", () => {
  it("closes the sheet at once after another Word was tapped", async () => {
    await renderWithCues();
    const reachedBelow = watchBelow();
    await openSheet();
    await clickText("Keine", 2);
    await expect.element(popUpWord).toHaveTextContent("Keine");

    await systemBack();
    await expect.element(popUp).not.toBeInTheDocument();
    expect(reachedBelow()).toBe(false);

    await systemBack();
    await expect.poll(reachedBelow).toBe(true);
  });

  it.each([
    ["the close button", () => popUpButton("Close").click()],
    ["a tap on the video", tapVideo],
  ])("goes on past a sheet closed by %s", async (_what, close) => {
    await renderWithCues();
    const reachedBelow = watchBelow();
    await openSheet();
    await close();
    await expect.element(popUp).not.toBeInTheDocument();

    await systemBack();

    await expect.poll(reachedBelow).toBe(true);
  });

  it("closes the sheet that took the place of a menu", async () => {
    // Wide enough for a Word beside the menu.
    await renderWithCues({ screen: [844, 390] });
    const reachedBelow = watchBelow();
    await subtitlesButton.click();
    expect(subtitlesMenu.elements()).toHaveLength(1);

    await clickText("Keine", 2);
    await expect.element(popUpWord).toHaveTextContent("Keine");
    expect(subtitlesMenu.elements()).toEqual([]);

    await systemBack();
    await expect.element(popUp).not.toBeInTheDocument();
    expect(reachedBelow()).toBe(false);
  });
});

describe("the focus", () => {
  it("is not taken by the sheet as it opens", async () => {
    await renderSheet();

    expect(popUp.element().contains(document.activeElement)).toBe(false);
  });
});

describe("the control panel", () => {
  useFakeTime();

  // A browser may report that the video plays until its own pause.
  it("stays while the sheet is open, and goes 3 s after it (PLAY-10)", async () => {
    const harness = await renderWithCues({ playing: true });
    vi.spyOn(harness.engine, "pause").mockImplementation(() => {});
    await openSheet();

    await pass(60_000);
    expect(panelShown()).toBe(true);

    harness.app.commands.run({ id: "pop.close" });
    await pass(0);
    await pass(3_000);
    expect(panelShown()).toBe(false);
  });

  it("has its slider above a low sheet, and a tap there seeks and closes", async () => {
    // Narrow enough for a panel of three rows.
    const { engine } = await renderSheet({ playing: true, screen: [320, 568] });

    // The sheet may cover its lower part.
    await page.getByRole("slider").click({ position: { x: 60, y: 10 } });

    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback).timeMs).toBeGreaterThan(10_000);
    expect(read(engine.playback).paused).toBe(true);
  });
});
