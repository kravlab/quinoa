// Fullscreen of core on the Fullscreen API (PLAY-5).
import type { Fullscreen } from "../core/fullscreen.ts";
import { createValue } from "../core/observable.ts";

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
