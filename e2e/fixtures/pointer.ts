// A finger or a mouse that a test holds down and moves by itself.
import type { Page } from "@playwright/test";

import { onPhone } from "./device.ts";

/** A place in the window, in CSS px. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** What is pressed on the screen, until it is lifted. */
export interface Press {
  /** Goes straight to this place, in a few moves. */
  moveTo(to: Point): Promise<void>;
  lift(): Promise<void>;
}

/** How many moves a way to another place has. */
const STEPS = 8;

/**
 * Puts a finger on the screen. The browser gets its touches as those of a real
 * one, and makes the pointer events, scrolls and clicks of them itself.
 */
export async function putFinger(page: Page, from: Point): Promise<Press> {
  const session = await page.context().newCDPSession(page);
  let at = from;
  /** Sends one event of the touch; a finger that is lifted has no point. */
  const send = (type: "touchStart" | "touchMove" | "touchEnd") =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [at],
    });
  await send("touchStart");
  return {
    async moveTo(to) {
      const start = at;
      for (let step = 1; step <= STEPS; step++) {
        const part = step / STEPS;
        at = {
          x: start.x + (to.x - start.x) * part,
          y: start.y + (to.y - start.y) * part,
        };
        await send("touchMove");
      }
    },
    async lift() {
      await send("touchEnd");
      await session.detach();
    },
  };
}

/** Holds the button of the mouse down at this place. */
async function pressMouse({ mouse }: Page, { x, y }: Point): Promise<Press> {
  await mouse.move(x, y);
  await mouse.down();
  return {
    moveTo: (to) => mouse.move(to.x, to.y, { steps: STEPS }),
    lift: () => mouse.up(),
  };
}

/** Presses this place as the user of the device does, and holds it. */
export const pressAt = (page: Page, at: Point) =>
  onPhone() ? putFinger(page, at) : pressMouse(page, at);
