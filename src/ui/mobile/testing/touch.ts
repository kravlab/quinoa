// The fingers of the tests of the mobile UI: events as a browser with a touch
// screen sends them. Each has the time of `performance.now`, which may be fake.
import { tick } from "svelte";

/** How far the fingers of the tests move for a swipe to begin. */
export { SLOP_PX } from "../swipe.ts";

/** A finger on the screen. */
interface Finger {
  /** What it landed on, which gets every event of its touch. */
  readonly target: Element;
  /** Where it is in the window. */
  x: number;
  y: number;
  /** Whether the browser still tells of its pointer: not once it pans. */
  hasPointer: boolean;
}

/** The fingers on the screen now, by their numbers. */
const down = new Map<number, Finger>();

/** The finger numbered `finger`, which has to be on the screen. */
function fingerOnScreen(finger: number): Finger {
  const found = down.get(finger);
  if (!found) throw new Error("The finger is not on the screen.");
  return found;
}

/** The id of the pointer of a finger; 1 is that of the mouse. */
const pointerIdOf = (finger: number) => finger + 2;

/** Dispatches `event` as one of the time that the test has reached. */
function dispatch(target: Element, event: Event): void {
  Object.defineProperty(event, "timeStamp", { value: performance.now() });
  target.dispatchEvent(event);
}

/** Sends an event of the pointer of a finger. */
function sendPointer(
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  finger: number,
  { target, x, y }: Finger,
): void {
  const init = { bubbles: true, pointerType: "touch", clientX: x, clientY: y };
  const pointerId = pointerIdOf(finger);
  dispatch(target, new PointerEvent(type, { ...init, pointerId }));
}

/**
 * Sends an event of the touch of a finger, with the touches of the fingers that
 * are on the screen now. Every event of a touch goes to the element that the
 * touch began on, also once that has left the page.
 */
async function sendTouch(
  type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
  finger: number,
  changed: Finger,
): Promise<void> {
  /** The touch of a finger, as the event lists it. */
  const touchOf = (identifier: number, { target, x, y }: Finger) =>
    new Touch({ identifier, target, clientX: x, clientY: y });
  const touches = [...down].map(([number, on]) => touchOf(number, on));
  const changedTouches = [touchOf(finger, changed)];
  const init = { bubbles: true, cancelable: true, touches, changedTouches };
  dispatch(changed.target, new TouchEvent(type, init));
  await tick();
}

/** Puts a finger on `target`; the browser tells of its pointer first. */
export async function touch(target: Element, finger = 0): Promise<void> {
  const { left, top, width, height } = target.getBoundingClientRect();
  const at = { x: left + width / 2, y: top + height / 2 };
  const landed = { target, ...at, hasPointer: true };
  sendPointer("pointerdown", finger, landed);
  down.set(finger, landed);
  await sendTouch("touchstart", finger, landed);
}

/** Moves a finger by this many px, in one step. */
export async function move(
  { x = 0, y = 0 }: { x?: number; y?: number },
  finger = 0,
): Promise<void> {
  const moved = fingerOnScreen(finger);
  moved.x += x;
  moved.y += y;
  if (moved.hasPointer) sendPointer("pointermove", finger, moved);
  await sendTouch("touchmove", finger, moved);
}

/** Whether the page keeps the browser from the moves of a finger. */
export async function takesMove(by: {
  x?: number;
  y?: number;
}): Promise<boolean> {
  let taken = false;
  /** Notes whether a handler of the page has prevented the move. */
  const listen = (event: Event) => (taken = event.defaultPrevented);
  window.addEventListener("touchmove", listen, { once: true });
  await move(by);
  return taken;
}

/**
 * Lets the browser take the move of a finger to scroll: it cancels the pointer,
 * while the finger stays on the screen and its touch goes on.
 */
export async function pan(finger = 0): Promise<void> {
  const panning = fingerOnScreen(finger);
  panning.hasPointer = false;
  sendPointer("pointercancel", finger, panning);
  await tick();
}

/**
 * Takes a finger off the screen; with "touchcancel" the browser has taken its
 * touch.
 */
export async function release(
  how: "touchend" | "touchcancel" = "touchend",
  finger = 0,
): Promise<void> {
  const lifted = fingerOnScreen(finger);
  down.delete(finger);
  if (lifted.hasPointer) {
    const type = how === "touchend" ? "pointerup" : "pointercancel";
    sendPointer(type, finger, lifted);
  }
  await sendTouch(how, finger, lifted);
}

/** Sends the click of a finger that has just been lifted, as the browser may. */
export async function click(target: Element, finger = 0): Promise<void> {
  const pointerId = pointerIdOf(finger);
  dispatch(target, new PointerEvent("click", { bubbles: true, pointerId }));
  await tick();
}

/** Taps `target`: a touch and, as the browser sends it last, the click. */
export async function tap(target: Element): Promise<void> {
  await touch(target);
  await release();
  await click(target);
}
