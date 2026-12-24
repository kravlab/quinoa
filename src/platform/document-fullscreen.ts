// Fullscreen of core on the Fullscreen API (PLAY-5).
import type { Fullscreen } from "../core/fullscreen.ts";
import { createValue } from "../core/observable.ts";

/** The part of the Keyboard Lock API used here, which TypeScript does not know. */
interface KeyboardLock {
  /** Gives the page these keys, which the browser would act on itself. */
  lock(codes: readonly string[]): Promise<void>;
  /** Gives the browser all of its keys back. */
  unlock(): void;
}

/**
 * Asks the browser for the Esc key, or gives it back. In fullscreen the browser
 * leaves on Esc by itself and the page never sees the key, so that the app could
 * not close only a menu with it (PLAY-25). With the key the page decides, and
 * holding Esc down still makes the browser leave.
 */
function holdEscape(held: boolean): void {
  const { keyboard } = navigator as Navigator & {
    readonly keyboard?: KeyboardLock;
  };
  if (!held) return keyboard?.unlock();
  // A browser that keeps the key to itself is no failure of entering: fullscreen
  // works, and Esc leaves it as in any page.
  keyboard?.lock(["Escape"]).catch(() => {});
}

/**
 * Takes the whole page to fullscreen, not the video alone, so that the Notices
 * stay visible there. One is enough for the app: it listens as long as the page
 * lives.
 */
export function createDocumentFullscreen(): Fullscreen {
  const page = document.documentElement;
  const active = createValue(false);
  /** Reads where the browser stands, which the user can change at any time. */
  const update = () => active.set(document.fullscreenElement === page);
  document.addEventListener("fullscreenchange", update);
  // Also when the user leaves without the app.
  active.subscribe(holdEscape);

  return {
    available: document.fullscreenEnabled,
    active,
    async enter() {
      // Asked again without a gesture, the browser would refuse.
      if (active.get()) return;
      // Nothing is awaited before this: the browser wants the user gesture.
      await page.requestFullscreen();
      // The promise may settle before the event.
      update();
    },
    async leave() {
      if (!active.get()) return;
      await document.exitFullscreen();
      update();
    },
  };
}
