// The keys of the desktop UI in the running component (PLAY-15). Which key runs
// which command is in bindings.test.ts.
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { read } from "../../core/observable.ts";
import { renderPlayer } from "./testing/render-desktop.ts";

describe("a held key", () => {
  it("seeks again with every repeat", async () => {
    const { engine } = await renderPlayer(100_000);

    // Down three times, of which the last two are repeats.
    await userEvent.keyboard("{Control>}[ArrowRight>3/]{/Control}");

    expect(read(engine.playback).timeMs).toBe(15_000);
  });

  it("steps the volume again with every repeat", async () => {
    const { engine } = await renderPlayer();

    await userEvent.keyboard("[ArrowDown>3/]");

    expect(engine.volume).toBe(0.85);
  });

  it("toggles nothing back with its repeats", async () => {
    const { engine } = await renderPlayer();

    await userEvent.keyboard("[KeyM>2/]");

    expect(engine.muted).toBe(true);
  });
});

describe("a bound key", () => {
  it("runs its command (Appendix B)", async () => {
    const { engine, fullscreen } = await renderPlayer();

    await userEvent.keyboard("[KeyF]");
    expect(read(fullscreen.active)).toBe(true);

    // PLAY-16.
    await userEvent.keyboard("[Escape]");
    expect(read(fullscreen.active)).toBe(false);

    await userEvent.keyboard("[BracketRight]");
    expect(engine.speed).toBe(1.25);
  });

  it("belongs to the app also on a focused slider", async () => {
    const { engine } = await renderPlayer(100_000);
    engine.seekTo(50_000);
    page.getByRole("slider", { name: "Playback position" }).element().focus();

    await userEvent.keyboard("[ArrowDown]");

    expect(engine.volume).toBe(0.95);
    expect(read(engine.playback).timeMs).toBe(50_000);
  });
});
