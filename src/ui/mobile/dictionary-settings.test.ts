// The dictionary settings of the mobile UI, a full-screen view: what opens and
// closes it, and what stays of the player behind it (UI-9, UI-12, POP-12).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { dictionaryNamed } from "../../core/testing/picked-dictionaries.ts";
import {
  addButton,
  openSettings,
  rowButton,
  rowNames,
  settings,
} from "../shared/testing/dictionary-settings.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { popUp, popUpButton } from "../shared/testing/translation-pop-up.ts";
import { renderPlayer, renderPlaying } from "./testing/render-mobile.ts";
import { renderSheet } from "./testing/sheet.ts";
import { controls } from "./testing/targets.ts";

/** The time slider, which stands for the whole control panel. */
const slider = page.getByRole("slider", { name: "Playback position" });

/** The Back button of the settings. */
const backButton = settings.getByRole("button", { name: "Back", exact: true });

describe("the dictionary settings", () => {
  it("open from the pop-up, which goes, and the video stays paused (POP-12, POP-24)", async () => {
    const { engine } = await renderSheet({ playing: true });

    await popUpButton("Connect a dictionary").click();

    await expect.element(settings).toBeVisible();
    await expect.element(popUp).not.toBeInTheDocument();
    expect(read(engine.playback).paused).toBe(true);
  });

  it("close with their Back button, and the video has played on (UI-9)", async () => {
    const harness = await renderPlaying();
    const session = read(harness.app.player.playbackSession);

    await openSettings(harness);
    await backButton.click();

    await expect.element(settings).not.toBeInTheDocument();
    expect(read(harness.engine.playback).paused).toBe(false);
    expect(read(harness.app.player.playbackSession)).toBe(session);
  });
});

describe("the focus", () => {
  it("goes to the title as they open, where a held Enter presses nothing", async () => {
    await renderSheet();
    const connect = popUpButton("Connect a dictionary").element();
    (connect as HTMLElement).focus();

    await userEvent.keyboard("{Enter>5/}");

    const title = settings.getByRole("heading", { name: "Dictionaries" });
    await expect.element(title).toHaveFocus();
  });
});

describe("the controls of the dictionary settings", () => {
  it("add a dictionary and remove it again", async () => {
    const harness = await renderSheet();
    await popUpButton("Connect a dictionary").click();
    harness.fileAccess.nextPick(dictionaryNamed("one", "One"));

    await addButton.click();
    await expect.poll(rowNames).toEqual(["One"]);
    await rowButton("One", "Remove").click();
    await rowButton("One", "Confirm remove").click();

    await expect.poll(() => harness.dictionaries).toEqual([]);
    expect(settings.elements()).toHaveLength(1);
  });
});

/** Presses Tab this many times, and returns what has the focus after each. */
async function tabStops(presses: number): Promise<Element[]> {
  const stops: Element[] = [];
  for (let press = 0; press < presses; press += 1) {
    await userEvent.tab();
    if (document.activeElement) stops.push(document.activeElement);
  }
  return stops;
}

describe("the player behind the dictionary settings", () => {
  it("is out of reach until they close, and a Notice is not", async () => {
    const harness = await renderPlayer();
    await openSettings(harness);
    harness.app.reportUnexpectedError(new Error("bug"));
    const notice = page.getByRole("alert");
    await expect.element(notice).toBeVisible();

    // More than there are, so that every one gets its turn.
    const stops = new Set(await tabStops(8));
    stops.delete(document.body);
    expect(stops).toEqual(
      new Set([...controls(settings.element()), ...controls(notice.element())]),
    );

    await backButton.click();
    await expect.element(settings).not.toBeInTheDocument();
    expect(await tabStops(20)).toContain(slider.element());
  });

  it("tells of its failure only once they have closed", async () => {
    const harness = await renderPlayer();
    harness.engine.fail(new Error("decode"));
    const failure = page.getByRole("alert");
    await expect.element(failure).toBeVisible();

    await openSettings(harness);
    expect(failure.elements()).toEqual([]);

    await backButton.click();
    await expect.element(failure).toBeVisible();
  });
});

describe("the control panel behind the dictionary settings", () => {
  useFakeTime();

  it("goes after 3 s of playback, and a tap on the video brings it back after them (PLAY-10)", async () => {
    const harness = await renderPlaying();
    harness.app.commands.run({ id: "dict.open-settings" });
    await tick();

    await pass(3_000);
    expect(panelShown()).toBe(false);
    expect(settings.elements()).toHaveLength(1);

    harness.app.commands.run({ id: "app.close-panel" });
    await tick();
    expect(panelShown()).toBe(false);
    await userEvent.click(page.getByTestId("video-area"));
    expect(panelShown()).toBe(true);
  });
});
