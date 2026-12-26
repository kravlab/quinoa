// A swipe that takes an element off the screen (ERR-8, POP-19). While the finger is down
// the element follows it one to one; then a transition finishes the way, which
// another touch can stop, as it could not stop a keyframe animation.
import { speedOf, track, type Finger } from "./finger.ts";

/** How far a finger moves, in px, before it is more than a tap that wobbles. */
export const SLOP_PX = 10;

/** How long the element takes to leave the screen. */
const LEAVE_MS = 150;

/** How long it takes to go back to its place. */
const RETURN_MS = 200;

/** The part of its size that the element has to be moved by to leave. */
const LEAVE_PART = 0.4;

/** The speed of a flick, in px per ms, which counts instead of the distance. */
const FLICK_SPEED = 0.5;

/** Whether the user wants nothing to move but what the finger itself moves. */
const reducesMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Which way an element is swiped. A place or an offset is in px along that way. */
interface Way {
  /** Where along this way a point of the window is. */
  at(point: { readonly x: number; readonly y: number }): number;
  /** How far along this way a transform has moved an element. */
  offsetIn(matrix: DOMMatrixReadOnly): number;
  /** The transform that moves an element by this much, a CSS length. */
  moveBy(length: string): string;
  /** The nearest offset to `px` that a finger can move the element to. */
  limit(px: number): number;
  /** How large the element is along this way. */
  sizeOf(element: HTMLElement): number;
  /** The offset, a CSS length, that takes an element at `offset` off the screen. */
  away(offset: number): string;
  /**
   * Whether a finger on `target` that sets off along this way, back for a negative
   * `along`, moves the `element` from its place. Otherwise the browser has it.
   */
  starts(along: number, target: Element, element: HTMLElement): boolean;
}

/** To the left or to the right. */
const SIDEWAYS: Way = {
  at: ({ x }) => x,
  offsetIn: ({ m41 }) => m41,
  moveBy: (length) => `translateX(${length})`,
  limit: (px) => px,
  sizeOf: (element) => element.offsetWidth,
  away: (offset) => `${Math.sign(offset) * 100}vw`,
  starts: () => true,
};

/** Whether anything from `target` up to `element` is scrolled away from its top. */
function isScrolled(target: Element, element: Element): boolean {
  if (target.scrollTop > 0) return true;
  const { parentElement } = target;
  return (
    target !== element &&
    parentElement !== null &&
    isScrolled(parentElement, element)
  );
}

/** Down only, off the bottom edge, where the element lies. */
const DOWN: Way = {
  at: ({ y }) => y,
  offsetIn: ({ m42 }) => m42,
  moveBy: (length) => `translateY(${length})`,
  limit: (px) => Math.max(0, px),
  sizeOf: (element) => element.offsetHeight,
  away: () => "100%",
  // What is scrolled goes back to its top first.
  starts: (along, target, element) => along > 0 && !isScrolled(target, element),
};

/**
 * An attachment that lets a finger swipe its element away to either side. The
 * element has to have `touch-action: pan-y`, which leaves the vertical moves to
 * the browser: it then cancels the pointer of a finger that scrolls. `onaway` is
 * called once the element is off the screen, and removes it; also if the element
 * goes before that, as the swipe has said what is to happen.
 */
export const swipeAway = (onaway: () => void) => swipe(SIDEWAYS, onaway);

/**
 * The same for an element at the bottom edge of the screen, which goes down. It
 * needs no `touch-action`: a finger that moves up, or down on something scrolled
 * in it, is left to the browser, and the moves of any other are kept from it.
 * Unlike `swipeAway` it takes back a leaving when the attachment ends: the
 * element is put back in its place, and `onaway` is not called. So an element
 * that stays for something else is to be given a new attachment.
 */
export const swipeDownAway = (onaway: () => void) =>
  swipe(DOWN, onaway, { takesBack: true });

/**
 * The attachment of a swipe along `way`; see `swipeAway`, and `swipeDownAway`
 * for `takesBack`.
 */
function swipe(way: Way, onaway: () => void, { takesBack = false } = {}) {
  return (element: HTMLElement) => {
    /** The one finger that is followed; others change nothing. */
    let finger: Finger | undefined;
    /** The pointer of the last finger that swiped. */
    let swiped: number | undefined;
    /** How far the element is from its place. */
    let offset = 0;

    /** Puts the element `px` from its place at once, as the finger moves. */
    const place = (px: number) => {
      offset = px;
      // Written directly: state would render the component for every move.
      element.style.transition = "none";
      element.style.transform = way.moveBy(`${px}px`);
    };

    /** Lets the element go back to its place, fast and then slower. */
    const goBack = () => {
      offset = 0;
      if (reducesMotion()) return place(0);
      element.style.transition = `transform ${RETURN_MS}ms cubic-bezier(0.165, 0.84, 0.44, 1)`;
      element.style.transform = "none";
    };

    const listening = new AbortController();
    /** The wait for the element to be off the screen. */
    let leaving: ReturnType<typeof setTimeout> | undefined;

    /**
     * Moves the element off the screen, the way it has been moved. No touch stops
     * it any more.
     */
    const leave = () => {
      listening.abort();
      if (reducesMotion()) return onaway();
      element.style.transition = `transform ${LEAVE_MS}ms ease-out`;
      element.style.transform = way.moveBy(way.away(offset));
      leaving = setTimeout(onaway, LEAVE_MS);
    };

    /** Whether the element leaves when `lifted` lets it go at `now`. */
    const leaves = (lifted: Finger, now: number) => {
      const speed = speedOf(lifted, now);
      if (Math.abs(speed) >= FLICK_SPEED) return speed * offset > 0;
      return Math.abs(offset) >= way.sizeOf(element) * LEAVE_PART;
    };

    /**
     * Begins to watch a finger or a pen, and catches an element on its way back.
     * A mouse does not swipe: one released elsewhere never tells this element.
     */
    const onpointerdown = (event: PointerEvent) => {
      if (finger || event.pointerType === "mouse") return;
      const { pointerId: id, x, y } = event;
      finger = { id, x, y, trail: [] };
      track(finger, way.at(event), event.timeStamp);
      const { transform } = getComputedStyle(element);
      const caughtAt = way.offsetIn(new DOMMatrixReadOnly(transform));
      if (caughtAt !== 0) place(caughtAt);
    };

    /** Leaves the finger alone, which the browser has taken or will take. */
    const onpointercancel = ({ pointerId }: PointerEvent) => {
      if (pointerId !== finger?.id) return;
      finger = undefined;
      if (offset !== 0) goBack();
    };

    /** Moves the element with the finger, once that swipes. */
    const onpointermove = (event: PointerEvent) => {
      if (event.pointerId !== finger?.id) return;
      track(finger, way.at(event), event.timeStamp);
      if (finger.origin === undefined) {
        const [x, y] = [event.x - finger.x, event.y - finger.y];
        if (Math.hypot(x, y) < SLOP_PX) return;
        const [along, across] = [way.at({ x, y }), way.at({ x: y, y: x })];
        const isAlong = Math.abs(along) > Math.abs(across);
        const target = event.target as Element;
        // One that is out of its place, on its way back, goes any way.
        const moves = offset !== 0 || way.starts(along, target, element);
        // The browser scrolls with this one, whatever way it goes then.
        if (!isAlong || !moves) return onpointercancel(event);
        // The element starts from where it is, not with a jump.
        swiped = finger.id;
        finger.origin = way.at(finger) + Math.sign(along) * SLOP_PX - offset;
      }
      place(way.limit(way.at(event) - finger.origin));
    };

    /**
     * Keeps the moves of a swipe from the browser. `touch-action` lets it do
     * nothing with them, but Chrome counts a fast one as a scroll all the same,
     * and drops the next tap, wherever that is, as one that stops the scrolling.
     */
    const ontouchmove = (event: TouchEvent) => {
      if (finger?.origin !== undefined) event.preventDefault();
    };

    /** Decides where the element goes from where the finger has left it. */
    const onpointerup = (event: PointerEvent) => {
      if (event.pointerId !== finger?.id) return;
      const lifted = finger;
      finger = undefined;
      if (offset === 0) return;
      if (leaves(lifted, event.timeStamp)) leave();
      else goBack();
    };

    /**
     * Keeps the click of a swipe from the button that it began on: to the browser
     * a short one may still be a tap. A click of the keyboard has another pointer.
     */
    const onclick = (event: MouseEvent) => {
      if (event instanceof PointerEvent && event.pointerId === swiped) {
        event.stopPropagation();
      }
    };

    const { signal } = listening;
    element.addEventListener("pointerdown", onpointerdown, { signal });
    element.addEventListener("pointermove", onpointermove, { signal });
    element.addEventListener("pointerup", onpointerup, { signal });
    element.addEventListener("pointercancel", onpointercancel, { signal });
    // Not passive, or it could prevent nothing.
    const active = { signal, passive: false };
    element.addEventListener("touchmove", ontouchmove, active);
    // Also while the element leaves.
    element.addEventListener("click", onclick, { capture: true });
    return () => {
      listening.abort();
      element.removeEventListener("click", onclick, { capture: true });
      if (!takesBack) return;
      clearTimeout(leaving);
      // Also one that a finger has moved, whose swipe no one follows any more.
      element.style.transition = "";
      element.style.transform = "";
    };
  };
}
