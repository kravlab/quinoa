// Which input keeps the control panel of the desktop UI on the screen, and which
// brings it back (PLAY-10).
import { PanelTimer } from "../shared/panel-timer.svelte.ts";

/** Whether the panel is shown, with the handlers of the window's events. */
export class PanelVisibility extends PanelTimer {
  /** Where the pointer last was on the screen. Not state, as in the timer. */
  #pointerAt = "";

  /**
   * Brings the panel back for the pointer, and notes whether a button is held,
   * as for dragging a slider. The browser also sends a move when the layout
   * changes under a resting pointer, the panel going away included: a move to
   * the same place on the screen with the same buttons is no input.
   */
  onpointer = ({ type, buttons, screenX, screenY }: PointerEvent) => {
    // Also tells the release where the browser never sent one.
    const held = type !== "pointercancel" && buttons !== 0;
    const at = `${screenX},${screenY}`;
    const resting =
      type === "pointermove" && at === this.#pointerAt && held === this.held;
    if (resting) return;
    this.#pointerAt = at;
    this.hold(held);
    this.show();
  };

  /**
   * Takes a key, whatever it does besides. Only Tab, which goes to the controls,
   * brings the panel back; the browser moves the focus after the event, by when
   * the panel is there. Any other key gives a shown panel its full time again.
   */
  onkey = ({ key }: KeyboardEvent) => {
    if (key === "Tab") this.show();
    else this.input();
  };

  /** Takes a turn of the wheel, which is input but brings nothing back. */
  onwheel = () => this.input();
}
