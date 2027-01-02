// The Audio menu of the desktop UI, which behaves like the Speed menu (PLAY-25).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import type { AppHarness } from "../../core/testing/app-harness.ts";
import { audioTrack, chooseAudio } from "../../core/testing/audio-tracks.ts";
import {
  audioButton,
  audioMenu,
  audioRows,
  checkedAudioRows,
  FOUR_AUDIO_TRACKS,
} from "../shared/testing/audio-menu.ts";
import { button } from "../shared/testing/locators.ts";
import { subtitlesButton } from "../shared/testing/subtitles-menu.ts";
import { renderPlayerWithAudio } from "./testing/render-desktop.ts";

describe("the Audio menu button", () => {
  it.each([
    ["two Audio tracks", [audioTrack(1), audioTrack(2)]],
    [
      "two of which one can be played",
      [audioTrack(1, { playable: false }), audioTrack(2)],
    ],
  ])("stands between Speed and Subtitles with %s", async (_, audioTracks) => {
    await renderPlayerWithAudio(audioTracks);

    await expect.element(audioButton).toHaveTextContent("Audio");
    await expect.element(audioButton).toHaveAttribute("aria-haspopup", "menu");
    const buttons: Element[] = [...document.querySelectorAll("button")];
    const at = buttons.indexOf(audioButton.element());
    expect(buttons[at - 1]).toBe(button("Speed: 1×").element());
    expect(buttons[at + 1]).toBe(subtitlesButton.element());
  });

  it.each([
    ["no Audio track", []],
    ["one", [audioTrack(1)]],
  ])("is not there with %s", async (_, audioTracks) => {
    await renderPlayerWithAudio(audioTracks);

    await expect.element(subtitlesButton).toBeVisible();
    expect(audioButton.elements()).toEqual([]);
  });
});

/** The row of the one of the four Audio tracks that cannot be played. */
const unplayableRow = audioRows.nth(2);

/** The desktop UI with the Audio menu open for the four Audio tracks. */
async function renderAudioMenu(): Promise<AppHarness> {
  const harness = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
  await audioButton.click();
  await expect.element(audioMenu).toBeVisible();
  return harness;
}

describe("the open Audio menu", () => {
  it("names every Audio track, with its codec and channels", async () => {
    await renderAudioMenu();

    for (const [index, name] of [
      "English AAC, stereo",
      "English · Commentary AAC, stereo",
      "Russian · Dub AC-3, 5.1 — not supported by the browser",
      "Audio 4 Opus, stereo",
    ].entries()) {
      await expect.element(audioRows.nth(index)).toHaveAccessibleName(name);
    }
    expect(audioRows.elements()).toHaveLength(4);
  });

  it("is on the Audio track that is heard, and marks it alone", async () => {
    const harness = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await chooseAudio(harness, 2);

    await audioButton.click();

    await expect.element(audioRows.nth(1)).toHaveFocus();
    expect(checkedAudioRows()).toEqual([2]);
  });

  it.each([
    ["another Audio track", 4],
    ["the one that is heard already", 1],
  ])("lets %s be heard, closes and gives the focus back", async (_, number) => {
    const { engine } = await renderAudioMenu();

    await audioRows.nth(number - 1).click();

    expect(read(engine.currentAudioTrack)).toBe(number);
    await expect.element(audioMenu).not.toBeInTheDocument();
    await expect.element(audioButton).toHaveFocus();
  });

  it.each([
    // `force`, as the browser driver would wait for the row to be enabled.
    ["a click", () => unplayableRow.click({ force: true })],
    ["Enter", () => userEvent.keyboard("[ArrowDown][ArrowDown][Enter]")],
  ])("does nothing on %s for one that cannot be played", async (_, press) => {
    const { engine } = await renderAudioMenu();
    await expect
      .element(unplayableRow)
      .toHaveAttribute("aria-disabled", "true");

    await press();

    await expect.element(unplayableRow).toHaveFocus();
    expect(engine.switches).toEqual([]);
    await expect.element(audioMenu).toBeVisible();
    expect(checkedAudioRows()).toEqual([1]);
  });

  it("marks the Audio track that A goes to, and stays open", async () => {
    await renderAudioMenu();

    await userEvent.keyboard("[KeyA]");

    await expect.poll(checkedAudioRows).toEqual([2]);
    // The focus stays on the row it was on.
    await expect.element(audioRows.nth(0)).toHaveFocus();
  });

  it("marks none while no Audio track is known to be heard", async () => {
    await renderPlayerWithAudio([
      audioTrack(1, { playable: false }),
      audioTrack(2, { playable: false }),
    ]);
    await audioButton.click();

    await expect.element(audioRows.nth(0)).toHaveFocus();
    expect(checkedAudioRows()).toEqual([]);
  });

  it("lets the user choose also while playback has failed (PLAY-19)", async () => {
    const { engine } = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    engine.fail(new Error("decode"));
    await expect.element(button("Retry")).toBeVisible();

    await audioButton.click();
    await audioRows.nth(1).click();
    await audioButton.click();

    await expect.poll(checkedAudioRows).toEqual([2]);
  });

  // A reopening, as Retry or the arrived decoder does, can find others.
  it("lists the Audio tracks as they are now", async () => {
    const harness = await renderPlayerWithAudio([audioTrack(1), audioTrack(2)]);
    harness.engine.fail(new Error("decode"));
    harness.nextOpen({
      durationMs: 100_000,
      audioTracks: FOUR_AUDIO_TRACKS,
    });
    await button("Retry").click();

    await audioButton.click();

    await expect.poll(() => audioRows.elements()).toHaveLength(4);
  });

  it("is closed by the Speed menu, and closes that", async () => {
    await renderAudioMenu();

    await button("Speed: 1×").click();
    await expect.element(audioMenu).not.toBeInTheDocument();
    expect(page.getByRole("menu").elements()).toHaveLength(1);

    await audioButton.click();
    await expect.element(audioMenu).toBeVisible();
    expect(page.getByRole("menu").elements()).toHaveLength(1);
  });

  it("is all that Esc closes", async () => {
    const { fullscreen } = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await userEvent.keyboard("[KeyF]");
    await audioButton.click();

    await userEvent.keyboard("[Escape]");

    await expect.element(audioMenu).not.toBeInTheDocument();
    await expect.element(audioButton).toHaveFocus();
    expect(read(fullscreen.active)).toBe(true);
  });
});
