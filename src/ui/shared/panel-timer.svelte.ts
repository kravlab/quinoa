// How long the control panel stays on the screen during playback (PLAY-10).
// Which events are input is for each UI to say.

/** How long the panel stays during playback without input (PLAY-10). */
const HIDE_AFTER_MS = 3_000;

/** Whether the panel is shown, and the timer that takes it away. */
export class PanelTimer {
  /** Whether the panel is on the screen; only the timer and `show` change it. */
  shown = $state(true);
  /**
   * The fields below are not state: nothing on the screen follows them, and an
   * effect that reads them must not run again when they change.
   */
  #playing = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #held = false;

  /** Whether an input is held, as `hold` was told last. */
  get held(): boolean {
    return this.#held;
  }

  /**
   * Lets the panel go away, for as long as a video plays. The caller runs what
   * it gets back when the playing ends, which brings the panel back.
   */
  whilePlaying(): () => void {
    this.#playing = true;
    this.input();
    return () => {
      this.#playing = false;
      this.show();
    };
  }

  /**
   * Puts the panel on the screen, with its full time ahead; also for what the UI
   * has to show in it.
   */
  show(): void {
    this.shown = true;
    this.input();
  }

  /**
   * Notes whether an input is held from now on, as a pressed button or a finger
   * on the screen. It is input for as long as it lasts, and so is its end.
   */
  hold(held: boolean): void {
    this.#held = held;
    this.input();
  }

  /**
   * Takes an input: starts the time without one again. It brings nothing back;
   * `show` does. The time runs only during playback, and not while an input is
   * held.
   */
  input(): void {
    clearTimeout(this.#timer);
    if (!this.#playing || this.#held) return;
    this.#timer = setTimeout(() => (this.shown = false), HIDE_AFTER_MS);
  }
}
