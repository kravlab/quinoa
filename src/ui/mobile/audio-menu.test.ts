// The Audio menu of the mobile UI, which behaves like the Speed menu there: it
// closes with Back (UI-12) and goes with the panel (PLAY-28).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";

import { read } from "../../core/observable.ts";
import { audioTrack } from "../../core/testing/audio-tracks.ts";
import {
  audioButton,
  audioMenu,
  audioRows,
  checkedAudioRows,
  FOUR_AUDIO_TRACKS,
} from "../shared/testing/audio-menu.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { subtitlesButton } from "../shared/testing/subtitles-menu.ts";
import { systemBack, watchBelow } from "./testing/back.ts";
import { renderPlayerWithAudio } from "./testing/render-mobile.ts";
import { tap } from "./testing/touch.ts";

describe("the Audio menu", () => {
  it("lets another Audio track be heard", async () => {
    const { engine } = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);

    await audioButton.click();
    await audioRows.nth(1).click();

    expect(read(engine.currentAudioTrack)).toBe(2);
    await expect.element(audioMenu).not.toBeInTheDocument();
    await audioButton.click();
    await expect.poll(checkedAudioRows).toEqual([2]);
  });

  it("is not there for a video with one Audio track", async () => {
    await renderPlayerWithAudio([audioTrack(1)]);

    await expect.element(subtitlesButton).toBeVisible();
    expect(audioButton.elements()).toEqual([]);
  });
});

describe("Back with the Audio menu open", () => {
  it("closes it, with the focus on its button (UI-12)", async () => {
    const reachedBelow = watchBelow();
    await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await audioButton.click();
    await expect.element(audioMenu).toBeVisible();

    await systemBack();

    await expect.element(audioMenu).not.toBeInTheDocument();
    await expect.element(audioButton).toHaveFocus();
    expect(reachedBelow()).toBe(false);
  });

  it("goes on past a menu that a choice has closed (UI-12)", async () => {
    await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    const reachedBelow = watchBelow();
    await audioButton.click();
    await audioRows.nth(1).click();
    await expect.element(audioMenu).not.toBeInTheDocument();

    await systemBack();

    await expect.poll(reachedBelow).toBe(true);
  });
});

describe("the Audio menu during playback", () => {
  useFakeTime();

  it("goes with the panel, and does not come back with it (PLAY-28)", async () => {
    const { engine } = await renderPlayerWithAudio(FOUR_AUDIO_TRACKS);
    await engine.play();
    await tick();
    (audioButton.element() as HTMLElement).click();
    await tick();
    expect(audioMenu.elements()).toHaveLength(1);

    await pass(3_000);
    expect(panelShown()).toBe(false);
    expect(audioMenu.elements()).toEqual([]);
    await tap(document.elementFromPoint(5, 5)!);

    expect(panelShown()).toBe(true);
    expect(audioMenu.elements()).toEqual([]);
  });
});
