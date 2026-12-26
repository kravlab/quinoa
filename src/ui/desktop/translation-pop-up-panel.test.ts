// The control panel while the Translation pop-up of the desktop UI is open
// (PLAY-10).
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";

import type { AppHarness } from "../../core/testing/app-harness.ts";
import { cuesOf } from "../shared/testing/cues.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { measured } from "../shared/testing/looks.ts";
import {
  clickText,
  popUp,
  popUpBox,
} from "../shared/testing/translation-pop-up.ts";
import { middleOf } from "../shared/testing/words.ts";
import { renderWithCues } from "./testing/render-pop-up.ts";

useFakeTime();

/** Whether the pop-up is there, without waiting: that moves the time on. */
const popUpShown = () => popUp.elements().length === 1;

/** Plays the video and opens the pop-up for a Word of it. */
async function openWhilePlaying({ engine }: AppHarness): Promise<void> {
  await engine.play();
  await tick();
  await clickText("panic");
  await tick();
  expect(popUpShown()).toBe(true);
}

describe("the control panel while the pop-up is open", () => {
  // A browser may report that the video plays until its own pause.
  it("stays, also while the video still plays for a moment", async () => {
    const harness = await renderWithCues();
    vi.spyOn(harness.engine, "pause").mockImplementation(() => {});
    await openWhilePlaying(harness);

    await pass(60_000);

    expect(popUpShown()).toBe(true);
    expect(panelShown()).toBe(true);
  });

  it("is back when the pop-up opens, and goes 3 s after it has closed", async () => {
    const harness = await renderWithCues();
    await harness.engine.play();
    await tick();
    await pass(3_000);
    expect(panelShown()).toBe(false);
    await measured();
    // Without a pointer, which would bring the panel back by itself.
    const { x, y } = middleOf("panic");
    (document.elementFromPoint(x, y) as HTMLElement).click();
    await tick();
    expect(popUpShown()).toBe(true);
    await pass(60_000);
    expect(panelShown()).toBe(true);

    harness.app.commands.run({ id: "pop.close" });
    await tick();

    await pass(2_999);
    expect(panelShown()).toBe(true);
    await pass(1);
    expect(panelShown()).toBe(false);
  });

  it("moves the Cue as it comes, and the pop-up goes with it", async () => {
    const harness = await renderWithCues();
    await harness.engine.play();
    await tick();
    await pass(3_000);
    await measured();
    const before = cuesOf(1).top();

    const { x, y } = middleOf("panic");
    (document.elementFromPoint(x, y) as HTMLElement).click();
    await tick();
    await measured();

    expect(cuesOf(1).top()).toBeLessThan(before - 10);
    const gap = cuesOf(1).top() - popUpBox().bottom;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(12);
  });
});
