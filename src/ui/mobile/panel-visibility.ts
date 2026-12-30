// Which input keeps the control panel of the mobile UI on the screen (PLAY-10,
// PLAY-28).
import { PanelTimer } from "../shared/panel-timer.svelte.ts";

/**
 * Whether the panel is shown, with the handlers of the window's events. None of
 * them brings a hidden panel back; a tap on the video does, with `show`.
 */
export class PanelVisibility extends PanelTimer {
  /**
   * Notes whether a finger is on the screen, from an event of a touch. These and
   * not the pointer events, since the browser cancels a pointer that begins to
   * scroll while its finger is still down.
   */
  readonly #ontouch = (event: Event) => {
    if (event instanceof TouchEvent) this.hold(event.touches.length > 0);
  };

  /**
   * Follows a new touch to its end. The rest of its events go to the element it
   * began on, which may leave the page before them, as a Word goes with its Cue:
   * they then no longer pass the window.
   */
  ontouchstart = (event: TouchEvent) => {
    this.#ontouch(event);
    event.target?.addEventListener("touchend", this.#ontouch);
    event.target?.addEventListener("touchcancel", this.#ontouch);
  };

  /** Takes a press, for the mouse of a touch device; a finger holds anyway. */
  onpointerdown = () => this.input();
}
