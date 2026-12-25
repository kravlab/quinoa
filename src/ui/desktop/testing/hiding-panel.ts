// What the tests about the panel that goes away during playback share
// (PLAY-10). Their time is fake: see `useFakeTime`. The tests about Notices
// move their own fake time on with its `pass`.
import { tick } from "svelte";
import { afterEach, beforeEach, vi } from "vitest";
import { page } from "vitest/browser";

import { renderPlayer } from "./render-desktop.ts";

/** The time slider, which stands for the whole panel. */
const slider = page.getByRole("slider", { name: "Playback position" });

/** Gives each test of the calling file a time that only `pass` moves on. */
export function useFakeTime(): void {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/**
 * Whether the panel is there. The tests do not wait with `expect.element`: it
 * moves the fake time on while it waits.
 */
export const panelShown = () => slider.elements().length === 1;

/** Lets `ms` go by and the UI follow. */
export async function pass(ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await tick();
}

/**
 * Sends a pointer event as the browser does, for a pointer at `x` on the screen
 * with `buttons` held down.
 */
export async function pointer(
  type: "pointermove" | "pointerdown" | "pointerup" | "pointercancel",
  { x = 0, buttons = 0 } = {},
): Promise<void> {
  const init = { bubbles: true, screenX: x, screenY: 10, buttons };
  document.body.dispatchEvent(new PointerEvent(type, init));
  await tick();
}

/** Opens the Speed menu without a pointer, which would be input. */
export async function openSpeedMenu(): Promise<void> {
  const button = page.getByRole("button", { name: /Speed/ }).element();
  (button as HTMLElement).click();
  await tick();
}

/** The desktop UI with a video that has just started to play. */
export async function renderPlaying() {
  const harness = await renderPlayer(100_000);
  await harness.engine.play();
  await tick();
  return harness;
}
