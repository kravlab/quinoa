// The sideways swipe that closes a Notice of the mobile UI (ERR-8). The browser's
// own part, which is what `touch-action` leaves to it, needs a real finger.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cdp, page } from "vitest/browser";

import { pass, useFakeTime } from "../shared/testing/hiding-panel.ts";
import {
  endTransitions,
  errorNotice,
  flick,
  ignoredFiles,
  offset,
  renderError,
  swipe,
  warnings,
} from "./testing/notices.ts";
import { renderPlayer } from "./testing/render-mobile.ts";
import { move, release, SLOP_PX, tap, touch } from "./testing/touch.ts";

useFakeTime();
// The Notices are 344 px wide on it.
beforeEach(() => page.viewport(360, 740));

describe("a Notice under a finger that moves sideways", () => {
  it("follows it, and leaves the browser the vertical moves", async () => {
    await renderError();
    await touch(errorNotice()!);

    await move({ x: SLOP_PX });
    await move({ x: 40 });
    expect(offset()).toBe(40);

    await move({ x: -90 });
    expect(offset()).toBe(-50);
    expect(getComputedStyle(errorNotice()!).touchAction).toBe("pan-y");
    await release();
  });
});

describe("a Notice under the mouse of a touch device", () => {
  // A mouse that is released elsewhere never tells the Notice of it.
  it("stays in its place while its button is held", async () => {
    await renderError();
    /** Sends an event of the mouse at this `clientX`. */
    const mouse = (type: string, clientX: number) =>
      errorNotice()!.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          pointerType: "mouse",
          clientX,
        }),
      );
    mouse("pointerdown", 100);

    mouse("pointermove", 100 + SLOP_PX);
    mouse("pointermove", 160);

    expect(offset()).toBe(0);
  });
});

describe("a Notice that the finger lets go", () => {
  it.each([
    ["right", 1],
    ["left", -1],
  ])(
    "leaves to the %s and closes, past two fifths of its width",
    async (_side, direction) => {
      const harness = await renderError();
      await swipe(direction * 145);
      await release();

      endTransitions();
      expect(Math.abs(offset())).toBeGreaterThanOrEqual(344);
      expect(Math.sign(offset())).toBe(direction);

      await pass(200);
      expect(errorNotice()).toBeUndefined();
      expect(harness.notices).toEqual([]);
    },
  );

  it.each([130, -130])(
    "goes back to its place when moved less, %i px",
    async (px) => {
      await renderError();
      await swipe(px);
      expect(offset()).toBe(px);

      await release();
      await pass(1_000);

      expect(errorNotice()!.getAnimations()).not.toEqual([]);
      endTransitions();
      expect(offset()).toBe(0);
    },
  );

  it.each([
    ["right", 1],
    ["left", -1],
  ])(
    "leaves to the %s and closes after a short but fast move",
    async (_side, direction) => {
      await renderError();
      await touch(errorNotice()!);
      await flick(direction * 60);

      await release();
      endTransitions();
      expect(Math.sign(offset())).toBe(direction);

      await pass(200);
      expect(errorNotice()).toBeUndefined();
    },
  );

  // The browser tells of the lift a frame or two after the last move.
  it("closes after a fast move also when its end comes late", async () => {
    await renderError();
    await touch(errorNotice()!);
    for (const x of [22, 22, 22, 22]) {
      await move({ x });
      await pass(33);
    }

    await release();
    await pass(200);

    expect(errorNotice()).toBeUndefined();
  });

  it("goes back to its place when the finger flicks it there", async () => {
    await renderError();
    await swipe(250);
    await flick(-60);
    expect(offset()).toBe(190);

    await release();
    await pass(1_000);

    endTransitions();
    expect(offset()).toBe(0);
  });
});

describe("a Notice on its way out", () => {
  it("is not held up by another touch", async () => {
    await renderError();
    await swipe(200);
    await release();

    await touch(errorNotice()!);

    expect(errorNotice()!.getAnimations()).not.toEqual([]);
    await release();
  });

  it("is closed also when newer Notices push it out first", async () => {
    // A warning, as opening a video closes the errors about opening one.
    const harness = await renderPlayer();
    await harness.open("a.mp4", "notes.txt");
    await touch(warnings()[0]!);
    await move({ x: SLOP_PX });
    await move({ x: 200 });
    await release();
    for (const name of ["1.txt", "2.txt", "3.txt"]) {
      await harness.open("a.mp4", name);
    }
    expect(ignoredFiles()).toEqual(["3.txt", "2.txt", "1.txt"]);
    await pass(200);

    // Makes room for the swiped warning, had it not been closed.
    await tap(warnings()[0]!.querySelector("button")!);

    expect(ignoredFiles()).toEqual(["2.txt", "1.txt"]);
  });
});

describe("a Notice on its way back", () => {
  /** Has a Notice go back, stopped midway, and returns how far it still is. */
  async function stopMidway(): Promise<number> {
    await swipe(130);
    await release();
    const [back] = errorNotice()!.getAnimations();
    back!.pause();
    back!.currentTime = 40;
    const midway = offset();
    expect(midway).toBeGreaterThan(10);
    expect(midway).toBeLessThan(120);
    return midway;
  }

  it("is caught where it is, and follows the finger from there", async () => {
    await renderError();
    const midway = await stopMidway();

    await touch(errorNotice()!);
    expect(offset()).toBe(midway);
    expect(errorNotice()!.getAnimations()).toEqual([]);

    await move({ x: -SLOP_PX });
    await move({ x: -30 });
    expect(offset()).toBe(midway - 30);
    await release();
  });

  it("goes on when the finger that caught it scrolls", async () => {
    await renderError();
    await stopMidway();
    await touch(errorNotice()!);

    await move({ y: 12 });

    expect(errorNotice()!.getAnimations()).not.toEqual([]);
    endTransitions();
    expect(offset()).toBe(0);
    await release();
  });
});

describe("with reduced motion", () => {
  // The provider's types, which declare `send`, would bring the globals of Node
  // into the page code.
  const session = cdp() as unknown as {
    send(method: string, params: object): Promise<unknown>;
  };
  /** Has the browser report this preference; "" is that of the device. */
  const prefer = (value: "reduce" | "") =>
    session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value }],
    });
  beforeEach(() => prefer("reduce"));
  afterEach(() => prefer(""));

  it("closes a Notice without a way out", async () => {
    await renderError();
    await swipe(200);

    await release();

    expect(errorNotice()).toBeUndefined();
  });

  it("puts a Notice back without a way", async () => {
    await renderError();
    await swipe(130);

    await release();

    expect(offset()).toBe(0);
  });
});

describe("a second finger", () => {
  it("changes nothing about the swipe of the first", async () => {
    await renderError();
    await touch(errorNotice()!, 1);
    await move({ x: SLOP_PX }, 1);
    await move({ x: 50 }, 1);

    await touch(errorNotice()!.querySelector("button")!, 2);
    await move({ x: -100 }, 2);
    await release("touchend", 2);
    expect(offset()).toBe(50);

    await move({ x: 10 }, 1);
    expect(offset()).toBe(60);
    await release("touchend", 1);
  });
});

describe("a Notice whose finger the browser takes", () => {
  it("goes back to its place", async () => {
    await renderError();
    await swipe(200);

    await release("touchcancel");
    await pass(1_000);

    expect(errorNotice()).toBeDefined();
    endTransitions();
    expect(offset()).toBe(0);
  });
});
