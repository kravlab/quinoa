// The time that the control panel stays during playback (PLAY-10).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PanelTimer } from "./panel-timer.svelte.ts";

describe("the timer of the control panel", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** The timer of a panel whose video plays and which has just gone. */
  function hiddenPanel(): PanelTimer {
    const panel = new PanelTimer();
    panel.whilePlaying();
    vi.advanceTimersByTime(3_000);
    return panel;
  }

  it("takes the panel away after 3 s of playback without input", () => {
    const panel = new PanelTimer();
    panel.whilePlaying();

    vi.advanceTimersByTime(2_999);
    expect(panel.shown).toBe(true);

    vi.advanceTimersByTime(1);
    expect(panel.shown).toBe(false);
  });

  it("keeps the panel while nothing plays", () => {
    const panel = new PanelTimer();

    panel.input();
    vi.advanceTimersByTime(10_000);

    expect(panel.shown).toBe(true);
  });

  it("brings the panel back when the playing ends, and keeps it", () => {
    const panel = new PanelTimer();
    const stop = panel.whilePlaying();
    vi.advanceTimersByTime(3_000);

    stop();
    vi.advanceTimersByTime(10_000);

    expect(panel.shown).toBe(true);
  });

  it("gives a shown panel its full time again for an input", () => {
    const panel = new PanelTimer();
    panel.whilePlaying();
    vi.advanceTimersByTime(2_000);

    panel.input();
    vi.advanceTimersByTime(2_999);
    expect(panel.shown).toBe(true);

    vi.advanceTimersByTime(1);
    expect(panel.shown).toBe(false);
  });

  it("brings the panel back when asked to, not for any input", () => {
    const panel = hiddenPanel();

    panel.input();
    expect(panel.shown).toBe(false);

    panel.show();
    expect(panel.shown).toBe(true);
  });

  it("takes the panel away again once it was brought back", () => {
    const panel = hiddenPanel();

    panel.show();
    vi.advanceTimersByTime(3_000);

    expect(panel.shown).toBe(false);
  });

  it("runs no time while an input is held, but the full time after it", () => {
    const panel = new PanelTimer();
    panel.whilePlaying();

    panel.hold(true);
    vi.advanceTimersByTime(10_000);
    expect(panel.shown).toBe(true);

    panel.hold(false);
    vi.advanceTimersByTime(2_999);
    expect(panel.shown).toBe(true);

    vi.advanceTimersByTime(1);
    expect(panel.shown).toBe(false);
  });

  it("does not bring the panel back for a held input", () => {
    const panel = hiddenPanel();

    panel.hold(true);
    panel.hold(false);

    expect(panel.shown).toBe(false);
  });
});
