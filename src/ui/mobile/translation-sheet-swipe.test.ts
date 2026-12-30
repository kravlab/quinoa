// The swipe down that closes the Translation pop-up of the mobile UI (POP-19). The
// browser's own part, the scrolling, needs a real finger.
import { describe, expect, it } from "vitest";

import { read } from "../../core/observable.ts";
import { pass, useFakeTime } from "../shared/testing/hiding-panel.ts";
import {
  popUp,
  popUpWord,
  tab,
  tabPanel,
} from "../shared/testing/translation-pop-up.ts";
import { middleOf } from "../shared/testing/words.ts";
import {
  endTransitions,
  offset,
  renderLongArticle,
  swipeDown,
} from "./testing/sheet.ts";
import {
  move,
  release,
  SLOP_PX,
  takesMove,
  tap,
  touch,
} from "./testing/touch.ts";

useFakeTime();

describe("the sheet under a finger", () => {
  it("follows it down and back up, but never above its place", async () => {
    await renderLongArticle();

    await swipeDown(90);
    expect(offset()).toBe(90);

    await move({ y: -50 });
    expect(offset()).toBe(40);

    await move({ y: -100 });
    expect(offset()).toBe(0);
    await release();
  });
});

/** Whether the sheet is there, without waiting: that moves the time on. */
const sheetShown = () => popUp.elements().length === 1;

/** Moves the finger by `px` in the 48 ms of three frames. */
async function flick(px: number): Promise<void> {
  for (let frame = 0; frame < 3; frame += 1) {
    await pass(16);
    await move({ y: px / 3 });
  }
}

// The sheet is 370 px high.
describe("the sheet that the finger lets go", () => {
  it("leaves down and closes, past two fifths of its height", async () => {
    const { engine } = await renderLongArticle({ playing: true });
    await swipeDown(155);
    await release();

    endTransitions();
    expect(offset()).toBe(370);
    expect(sheetShown()).toBe(true);

    await pass(200);
    expect(sheetShown()).toBe(false);
    expect(read(engine.playback).paused).toBe(false);
  });

  it("goes back to its place when moved less", async () => {
    await renderLongArticle();
    await swipeDown(140);

    await release();
    await pass(1_000);

    expect(offset()).toBeGreaterThan(0);
    endTransitions();
    expect(offset()).toBe(0);
    expect(sheetShown()).toBe(true);
  });

  it("closes after a short but fast move down", async () => {
    await renderLongArticle();
    await touch(popUpWord.element());
    await flick(60);

    await release();
    await pass(200);

    expect(sheetShown()).toBe(false);
  });

  it("stays after a fast move up", async () => {
    await renderLongArticle();
    await touch(popUpWord.element());
    await flick(-60);
    expect(offset()).toBe(0);

    await release();
    await pass(1_000);

    expect(sheetShown()).toBe(true);
  });

  it("is caught on its way back, and goes up with the finger too", async () => {
    await renderLongArticle();
    await swipeDown(140);
    await release();
    const [back] = document.getAnimations();
    back!.pause();
    back!.currentTime = 40;
    const midway = offset();
    expect(midway).toBeGreaterThan(20);

    await touch(popUpWord.element());
    await move({ y: -SLOP_PX });
    await move({ y: -15 });

    expect(offset()).toBe(midway - 15);
    await release();
  });
});

describe("a sheet on its way out, as another Word is tapped", () => {
  it("stays for that Word, at its place, with the video paused (POP-8)", async () => {
    const { engine } = await renderLongArticle({ playing: true });
    await swipeDown(155);
    await release();

    // Not `clickText`: it moves the time on while it waits, and a slow one closes
    // the sheet.
    const { x, y } = middleOf("Don't");
    await tap(document.elementFromPoint(x, y)!);
    await pass(200);

    expect(sheetShown()).toBe(true);
    expect(popUpWord.element().textContent).toBe("Don't");
    expect(offset()).toBe(0);
    expect(document.getAnimations()).toEqual([]);
    expect(read(engine.playback).paused).toBe(true);

    // It is swiped away again, and the video that played at first plays on.
    await swipeDown(300);
    await release();
    await pass(200);

    expect(sheetShown()).toBe(false);
    expect(read(engine.playback).paused).toBe(false);
  });
});

describe("a finger that lands on the article", () => {
  it("moves the sheet when the article is at its top", async () => {
    await renderLongArticle();

    await swipeDown(60, tabPanel.element());

    expect(offset()).toBe(60);
    await release();
  });

  it("leaves the browser the move down that scrolls it back", async () => {
    await renderLongArticle();
    tabPanel.element().scrollTop = 200;

    await swipeDown(250, tabPanel.element().querySelector("article")!);
    expect(offset()).toBe(0);
    await release();
    await pass(200);

    expect(sheetShown()).toBe(true);
  });

  it("still swipes from the Tabs above a scrolled article", async () => {
    await renderLongArticle();
    tabPanel.element().scrollTop = 200;

    await swipeDown(60, tab("English").element());

    expect(offset()).toBe(60);
    await release();
  });

  it("leaves the browser the move up that scrolls it on", async () => {
    await renderLongArticle();
    await touch(tabPanel.element());

    expect(await takesMove({ y: -SLOP_PX })).toBe(false);
    expect(await takesMove({ y: -40 })).toBe(false);

    expect(offset()).toBe(0);
    await release();
  });
});

describe("a finger that moves sideways", () => {
  it("leaves the sheet in its place, and the browser its moves", async () => {
    await renderLongArticle();
    await touch(tab("English").element());

    expect(await takesMove({ x: -SLOP_PX })).toBe(false);
    await move({ x: -40, y: 60 });

    expect(offset()).toBe(0);
    await release();
  });
});
