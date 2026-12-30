// What a finger on a Notice of the mobile UI does when it does not swipe it away
// (ERR-8, PLAY-28).
import { beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import { srtFile } from "../../core/testing/srt-file.ts";
import {
  panelShown,
  pass,
  useFakeTime,
} from "../shared/testing/hiding-panel.ts";
import { errorNotice, flick, offset, renderError } from "./testing/notices.ts";
import { renderPlayer, renderPlaying } from "./testing/render-mobile.ts";
import {
  click,
  move,
  release,
  SLOP_PX,
  takesMove,
  tap,
  touch,
} from "./testing/touch.ts";

useFakeTime();
// The Notices are 344 px wide on it.
beforeEach(() => page.viewport(360, 740));

describe("the browser", () => {
  // Chrome begins a scroll with it otherwise, though the Notice lets it do
  // nothing sideways, and after a flick it then drops the next tap.
  it("is kept from a swipe, and not from another move", async () => {
    await renderError();
    await touch(errorNotice()!);
    expect(await takesMove({ x: 3 })).toBe(false);
    expect(await takesMove({ x: SLOP_PX })).toBe(true);
    await release();

    await touch(errorNotice()!);
    expect(await takesMove({ y: 20 })).toBe(false);
    await release();
  });
});

describe("a finger on a Notice that is no swipe", () => {
  it("does not move the Notice once it has gone up or down", async () => {
    await renderError();
    await touch(errorNotice()!);

    await move({ x: 9, y: 12 });
    await move({ x: 200 });
    expect(offset()).toBe(0);

    await release();
    await pass(1_000);
    expect(errorNotice()).toBeDefined();
  });

  it("does not press the button that a short swipe began on", async () => {
    const harness = await renderError();
    const close = errorNotice()!.querySelector("button")!;

    await touch(close);
    await move({ x: SLOP_PX });
    await move({ x: 3 });
    await pass(1_000);
    await release();
    // The browser allows a tap more than this.
    await click(close);

    expect(harness.notices).toHaveLength(1);
  });

  it("does not run the action that a swipe out began on", async () => {
    const harness = await renderPlayer();
    await harness.pickFile(1, srtFile("track-1.srt", ""));
    const unload = [...errorNotice()!.querySelectorAll("button")].find(
      (each) => each.textContent === "Unload",
    )!;

    await touch(unload);
    await flick(60);
    await release();
    await click(unload);
    await pass(200);

    expect(errorNotice()).toBeUndefined();
    expect(harness.trackOrNull(1)).not.toBeNull();
  });

  it("presses a button when it is a tap that wobbles", async () => {
    const harness = await renderError();
    const close = errorNotice()!.querySelector("button")!;

    await touch(close);
    await move({ x: 6, y: 5 });
    expect(offset()).toBe(0);
    await release();
    await click(close);

    expect(harness.notices).toEqual([]);
  });

  it("does not reach the video below, which would show the panel", async () => {
    const harness = await renderPlaying();
    await harness.open("a.mp4", "b.mp4");
    await pass(3_000);
    expect(panelShown()).toBe(false);
    const { x, y, width, height } = errorNotice()!.getBoundingClientRect();

    await tap(document.elementFromPoint(x + width / 2, y + height / 2)!);

    expect(panelShown()).toBe(false);
  });
});
