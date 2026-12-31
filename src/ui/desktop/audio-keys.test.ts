// The key A of the desktop UI, and what the screen says after a switch to another
// Audio track (SUB-37, SUB-42).
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import {
  audioButton,
  audioRows,
  FOUR_AUDIO_TRACKS,
} from "../shared/testing/audio-menu.ts";
import { renderPlayerWithAudio } from "./testing/render-desktop.ts";

/** The message in the centre of the video. */
const feedback = page.getByTestId("feedback");

describe("the key A", () => {
  it("goes to the next Audio track and names it on the screen", async () => {
    const { engine } = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);

    await userEvent.keyboard("[KeyA]");

    await expect.element(feedback).toHaveTextContent("English · Commentary");
    expect(read(engine.currentAudioTrack)).toBe(2);
  });

  it("moves one on while it is held (D4)", async () => {
    const { engine } = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);

    // Down three times, of which the last two are repeats.
    await userEvent.keyboard("[KeyA>3/]");

    await expect.element(feedback).toBeVisible();
    expect(engine.switches).toEqual([2]);
  });
});

describe("a choice in the Audio menu", () => {
  it("names the new Audio track on the screen", async () => {
    await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);

    await audioButton.click();
    await audioRows.nth(3).click();

    await expect.element(feedback).toHaveTextContent("Audio 4");
  });

  it("shows a Notice when it fails, and the mark stays", async () => {
    const { engine } = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    engine.refuseSwitch(new Error("no copy"));

    await audioButton.click();
    await audioRows.nth(1).click();

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(
        "The audio track “English · Commentary” could not be played.",
      );
    expect(feedback.elements()).toEqual([]);
    await audioButton.click();
    await expect.element(audioRows.nth(0)).toBeChecked();
  });
});
