// What keys and the wheel do to the panel that goes away during playback, and
// what input keeps a shown one (PLAY-10).
import { tick } from "svelte";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import {
  openSpeedMenu,
  panelShown,
  pass,
  pointer,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { renderPlaying } from "./testing/render-desktop.ts";

useFakeTime();

/** Sends an event of the keyboard or the wheel to whatever has the focus. */
async function send(event: Event): Promise<void> {
  (document.activeElement ?? document.body).dispatchEvent(event);
  await tick();
}

/** A keydown of the key `code`, a repeat of a held key if `repeat`. */
const keydown = (code: string, repeat = false) =>
  new KeyboardEvent("keydown", { code, key: code, repeat, bubbles: true });

/** A turn of the wheel. */
const wheel = () => new WheelEvent("wheel", { bubbles: true });

describe("the Tab key", () => {
  it("brings the panel back and moves the focus into it", async () => {
    await renderPlaying();
    await pass(3_000);

    await userEvent.keyboard("{Tab}");
    await tick();

    expect(panelShown()).toBe(true);
    expect(document.activeElement).toBe(
      page.getByRole("button", { name: "Pause" }).element(),
    );
  });

  it("does so also after the panel took the focus away with it", async () => {
    await renderPlaying();
    await userEvent.keyboard("{Tab}{Tab}");
    await pass(3_000);

    await userEvent.keyboard("{Tab}");
    await tick();

    expect(document.activeElement?.closest("main")).not.toBeNull();
  });
});

describe("input while the panel is shown", () => {
  it.each([
    ["a key", () => send(keydown("KeyM"))],
    ["a repeat of a held key", () => send(keydown("ArrowDown", true))],
    ["a turn of the wheel", () => send(wheel())],
    ["a move of the mouse", () => pointer("pointermove", { x: 100 })],
    [
      "a press of the mouse",
      () => pointer("pointerdown").then(() => pointer("pointerup")),
    ],
  ])("gives it 3 s again: %s", async (_input, act) => {
    await renderPlaying();
    await pass(2_000);

    await act();

    await pass(2_999);
    expect(panelShown()).toBe(true);
    await pass(1);
    expect(panelShown()).toBe(false);
  });

  // The menu keeps these keys for itself: they never reach the window again.
  it("gives it 3 s again: a key of the open Speed menu", async () => {
    await renderPlaying();
    await openSpeedMenu();
    await pass(2_000);

    await send(keydown("ArrowDown"));

    expect(document.activeElement?.textContent.trim()).toBe("1.25×");
    await pass(2_999);
    expect(panelShown()).toBe(true);
    await pass(1);
    expect(panelShown()).toBe(false);
  });

  it("is not what another key is once the panel is away", async () => {
    await renderPlaying();
    await pass(3_000);

    await userEvent.keyboard("[KeyM][ArrowUp][BracketRight]");
    await send(wheel());

    expect(panelShown()).toBe(false);
  });
});
