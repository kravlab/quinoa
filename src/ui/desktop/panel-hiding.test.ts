// When the control panel of the desktop UI goes away during playback, and what
// the pointer does about it (PLAY-10).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import type { AppHarness } from "../../core/testing/app-harness.ts";
import {
  panelShown,
  pass,
  pointer,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { renderPlaying, renderPlayer } from "./testing/render-desktop.ts";

useFakeTime();

describe("the panel during playback", () => {
  it("goes away after 3 s without input, not before", async () => {
    await renderPlaying();

    await pass(2_999);
    expect(panelShown()).toBe(true);

    await pass(1);
    expect(panelShown()).toBe(false);
  });
});

describe("the hidden panel", () => {
  it("is back when the mouse moves, for another 3 s", async () => {
    await renderPlaying();
    await pass(3_000);

    await pointer("pointermove", { x: 100 });
    expect(panelShown()).toBe(true);

    await pass(2_999);
    expect(panelShown()).toBe(true);
    await pass(1);
    expect(panelShown()).toBe(false);
  });

  // The browser sends one when the layout changes under a resting pointer.
  it("stays away for a move of a pointer that rests", async () => {
    await renderPlaying();
    await pointer("pointermove", { x: 100 });
    await pass(3_000);

    await pointer("pointermove", { x: 100 });

    expect(panelShown()).toBe(false);
  });

  it("is back when a button of the mouse is pressed", async () => {
    await renderPlaying();
    await pass(3_000);

    await pointer("pointerdown", { buttons: 1 });

    expect(panelShown()).toBe(true);
  });
});

describe("the real pointer of the browser", () => {
  it("brings the panel back by moving over the picture", async () => {
    await renderPlaying();
    const video = page.getByTestId("video-area");
    await userEvent.hover(video, { position: { x: 20, y: 20 } });
    await pass(3_000);
    expect(panelShown()).toBe(false);

    await userEvent.hover(video, { position: { x: 120, y: 60 } });
    await tick();

    expect(panelShown()).toBe(true);
  });
});

describe("a held button of the mouse", () => {
  it.each(["pointerup", "pointercancel"] as const)(
    "keeps the panel until %s, and 3 s longer",
    async (release) => {
      await renderPlaying();
      await pointer("pointerdown", { buttons: 1 });

      await pass(60_000);
      expect(panelShown()).toBe(true);

      await pointer(release);
      await pass(2_999);
      expect(panelShown()).toBe(true);
      await pass(1);
      expect(panelShown()).toBe(false);
    },
  );

  // As when the menu of the browser takes the release for itself.
  it("counts as released once a move shows no button held", async () => {
    await renderPlaying();
    await pointer("pointerdown", { x: 100, buttons: 1 });
    await pass(60_000);
    expect(panelShown()).toBe(true);

    await pointer("pointermove", { x: 100 });
    await pass(3_000);

    expect(panelShown()).toBe(false);
  });
});

describe("the panel of a paused video", () => {
  it("stays without any input, until the video plays", async () => {
    const { engine } = await renderPlayer(100_000);
    await tick();

    await pass(60_000);
    expect(panelShown()).toBe(true);

    await engine.play();
    await tick();
    await pass(3_000);
    expect(panelShown()).toBe(false);
  });
});

describe("the panel of a video that stops playing", () => {
  it.each([
    ["is paused", ({ engine }: AppHarness) => engine.pause()],
    ["has ended", ({ engine }: AppHarness) => engine.advance(100_000)],
    ["fails", ({ engine }: AppHarness) => engine.fail(new Error("decode"))],
  ])("is back at once when it %s, and stays", async (_how, stopPlaying) => {
    const harness = await renderPlaying();
    await pass(3_000);
    expect(panelShown()).toBe(false);

    stopPlaying(harness);
    await tick();
    expect(panelShown()).toBe(true);

    await pass(60_000);
    expect(panelShown()).toBe(true);
  });

  it("gets 3 s again when it plays on", async () => {
    const { engine } = await renderPlaying();
    await pass(3_000);
    engine.pause();
    await tick();

    await engine.play();
    await tick();

    await pass(2_999);
    expect(panelShown()).toBe(true);
    await pass(1);
    expect(panelShown()).toBe(false);
  });
});
