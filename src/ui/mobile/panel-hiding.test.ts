// When the control panel of the mobile UI goes away during playback, and what a
// finger does about it (PLAY-10, PLAY-28).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import type { AppHarness } from "../../core/testing/app-harness.ts";
import { clickWord } from "../../core/testing/clicked-word.ts";
import { cueBlocks } from "../shared/testing/cues.ts";
import {
  openSpeedMenu,
  panelShown,
  pass,
  pointer,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import {
  subtitlesButton,
  subtitlesMenu,
} from "../shared/testing/subtitles-menu.ts";
import { showCues } from "../shared/testing/translation-pop-up.ts";
import { renderPlayer, renderPlaying } from "./testing/render-mobile.ts";
import { release, tap, touch } from "./testing/touch.ts";

useFakeTime();

/** What a finger hits at the top left of the video, beside the subtitles. */
const videoCorner = () => document.elementFromPoint(5, 5)!;

/** The panel is there for 3 s more, and no longer. */
async function expectFullTime(): Promise<void> {
  await pass(2_999);
  expect(panelShown()).toBe(true);
  await pass(1);
  expect(panelShown()).toBe(false);
}

describe("the panel during playback", () => {
  it("goes away after 3 s without input, not before", async () => {
    await renderPlaying();

    await expectFullTime();
  });

  it.each([
    ["is paused", ({ engine }: AppHarness) => engine.pause()],
    ["has ended", ({ engine }: AppHarness) => engine.advance(100_000)],
    ["fails", ({ engine }: AppHarness) => engine.fail(new Error("decode"))],
  ])("is back when the video %s, and stays", async (_how, stopPlaying) => {
    const harness = await renderPlaying();
    await pass(3_000);
    expect(panelShown()).toBe(false);

    stopPlaying(harness);
    await tick();
    expect(panelShown()).toBe(true);

    await pass(60_000);
    expect(panelShown()).toBe(true);
  });

  it("is back with the Translation pop-up, and stays while that is open", async () => {
    const harness = await renderPlayer(100_000);
    await showCues(harness);
    await harness.engine.play();
    await tick();
    await pass(3_000);
    expect(panelShown()).toBe(false);
    // The browser has not reported its pause yet.
    harness.engine.pause = () => {};

    clickWord(harness, "panic");
    await tick();
    expect(panelShown()).toBe(true);

    await pass(60_000);
    expect(panelShown()).toBe(true);
  });
});

describe("a tap on the video", () => {
  it("shows the hidden panel, for another 3 s", async () => {
    await renderPlaying();
    await pass(3_000);
    expect(panelShown()).toBe(false);

    await tap(videoCorner());

    expect(panelShown()).toBe(true);
    await expectFullTime();
  });

  it("never hides the panel, and gives it 3 s again", async () => {
    await renderPlaying();
    await pass(2_000);

    await tap(videoCorner());

    expect(panelShown()).toBe(true);
    await expectFullTime();
  });

  it("shows it also beside the Words of a Cue", async () => {
    await page.viewport(844, 390);
    const harness = await renderPlayer(100_000);
    await showCues(harness);
    await harness.engine.play();
    await tick();
    await pass(3_000);
    expect(panelShown()).toBe(false);
    const cue = cueBlocks()[0]!.getBoundingClientRect();

    await tap(document.elementFromPoint(cue.left - 10, cue.top + 5)!);

    expect(panelShown()).toBe(true);
  });
});

describe("a touch that is no tap on the video", () => {
  it("leaves the panel hidden", async () => {
    await renderPlaying();
    await pass(3_000);

    // One that the browser takes, and one beside the picture.
    await touch(videoCorner());
    await release("touchcancel");
    await tap(page.getByRole("main").element());

    expect(panelShown()).toBe(false);
  });
});

describe("a finger on the screen", () => {
  it.each(["touchend", "touchcancel"] as const)(
    "keeps the panel until %s, and 3 s longer",
    async (how) => {
      await renderPlaying();
      await touch(subtitlesButton.element());

      await pass(60_000);
      expect(panelShown()).toBe(true);

      await release(how);
      await expectFullTime();
    },
  );

  it("keeps it also when another finger is lifted", async () => {
    await renderPlaying();
    await touch(videoCorner(), 1);
    await touch(subtitlesButton.element(), 2);

    await release("touchend", 2);
    await pass(60_000);
    expect(panelShown()).toBe(true);

    await release("touchend", 1);
    await expectFullTime();
  });

  // As with a Word whose Cue ends under the finger: the events of the touch
  // still go to it, and no longer reach the window.
  it("counts as lifted also when what it was on has left the page", async () => {
    await renderPlaying();
    const word = document.createElement("span");
    page.getByTestId("subtitles").element().append(word);
    await touch(word);
    word.remove();

    await release();

    await expectFullTime();
  });
});

describe("a press of a mouse on a touch device", () => {
  it("gives the panel 3 s again", async () => {
    await renderPlaying();
    await pass(2_000);

    await pointer("pointerdown", { buttons: 1 });

    await expectFullTime();
  });
});

describe("the menus of the panel", () => {
  it("go with it, and do not come back with it (PLAY-28)", async () => {
    await renderPlaying();
    await openSpeedMenu();
    expect(page.getByRole("menu").elements()).toHaveLength(1);
    await pass(3_000);
    await tap(videoCorner());
    expect(panelShown()).toBe(true);
    expect(page.getByRole("menu").elements()).toHaveLength(0);

    (subtitlesButton.element() as HTMLElement).click();
    await tick();
    expect(subtitlesMenu.elements()).toHaveLength(1);
    await pass(3_000);
    await tap(videoCorner());
    expect(panelShown()).toBe(true);
    expect(subtitlesMenu.elements()).toHaveLength(0);
  });
});
