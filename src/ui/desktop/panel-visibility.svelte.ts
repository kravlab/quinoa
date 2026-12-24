// When the control panel of the desktop UI is on the screen (PLAY-10).

/** How long the panel stays during playback without input (PLAY-10). */
const HIDE_AFTER_MS = 3_000;

/** Whether the panel is shown, and the timer that takes it away. */
export class PanelVisibility {
  /** Whether the panel is on the screen. */
  shown = $state(true);
  /**
   * The fields below are not state: nothing on the screen follows them, and an
   * effect that reads them must not run again when they change.
   */
  #playing = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** Where the pointer last was on the screen. */
  #pointerAt = "";
  /** Whether a button of the pointer is down, as for dragging a slider. */
  #held = false;

  /**
   * Lets the panel go away, for as long as a video plays. The caller runs what
   * it gets back when the playing ends, which brings the panel back.
   */
  whilePlaying(): () => void {
    this.#playing = true;
    this.#restart();
    return () => {
      this.#playing = false;
      this.show();
    };
  }

  /**
   * Brings the panel back for the pointer, and notes whether a button is held.
   * The browser also sends a move when the layout changes under a resting
   * pointer, the panel going away included: a move to the same place on the
   * screen with the same buttons is no input.
   */
  onpointer = ({ type, buttons, screenX, screenY }: PointerEvent) => {
    const wasHeld = this.#held;
    // Also tells the release where the browser never sent one.
    this.#held = type !== "pointercancel" && buttons !== 0;
    const at = `${screenX},${screenY}`;
    const resting =
      type === "pointermove" &&
      at === this.#pointerAt &&
      this.#held === wasHeld;
    this.#pointerAt = at;
    if (!resting) this.show();
  };

  /**
   * Takes a key, whatever it does besides. Only Tab, which goes to the controls,
   * brings the panel back; the browser moves the focus after the event, by when
   * the panel is there. Any other key gives a shown panel its full time again.
   */
  onkey = ({ key }: KeyboardEvent) => {
    if (key === "Tab") this.show();
    else this.#restart();
  };

  /** Takes a turn of the wheel, which is input but brings nothing back. */
  onwheel = () => this.#restart();

  /**
   * Puts the panel on the screen, with its full time ahead, as input does; also
   * for what the UI has to show in it.
   */
  show() {
    this.shown = true;
    this.#restart();
  }

  /**
   * Starts the time without input again. It runs only during playback, and not
   * while a button is held, which is input for as long as it lasts.
   */
  #restart() {
    clearTimeout(this.#timer);
    if (!this.#playing || this.#held) return;
    this.#timer = setTimeout(() => (this.shown = false), HIDE_AFTER_MS);
  }
}
