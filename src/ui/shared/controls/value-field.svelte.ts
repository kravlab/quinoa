// The text field that the shown value of a setting turns into (PLAY-13).
import { flushSync } from "svelte";

/** A number between the buttons of a Stepper, which can also be typed. */
export interface TypedNumber {
  /** What the number is, which names the field. */
  name: string;
  /** The name of the button that opens the field: it holds the shown value. */
  label: string;
  /** What stands beside the field. */
  unit: string;
  /** The number now. */
  now: number;
  /** What Up and Down add to the number and take from it. */
  step: number;
  /** The text of a number without its unit, as the field holds it. */
  write: (value: number) => string;
  /** The number of a typed text; null for what is not one. */
  parse: (text: string) => number | null;
  /**
   * The number that the setting takes for a typed one; left out where every
   * number is taken. Up and Down step from that number and stay with such ones.
   */
  nearest?: (value: number) => number;
  /** Applies a number that was typed. */
  set: (value: number) => void;
  /**
   * Whether buttons for the sign and the colon stand beside the field: the
   * numeric keyboard of a phone may have no key for either.
   */
  signAndColon?: boolean;
}

/** The keys that change the number in the field, with the steps they take. */
const STEP_KEYS: Readonly<Record<string, number>> = {
  ArrowUp: 1,
  ArrowDown: -1,
};

/** Whether a modifier key is held with the key of an event. */
const hasModifier = (event: KeyboardEvent) =>
  event.ctrlKey || event.altKey || event.metaKey || event.shiftKey;

/**
 * The field of one number. Its methods run in the handlers of events, where the
 * focus must never drop to the page for a moment: that closes the Subtitles menu.
 */
export class ValueFieldState {
  /** What holds the button, or the text field and what belongs to it. */
  root: HTMLElement | undefined;
  /** The button with the shown value, while it is there. */
  button: HTMLButtonElement | undefined;
  /** The text field, while it is there. */
  input: HTMLInputElement | undefined;

  readonly #typed: () => TypedNumber;
  readonly #onopenchange: (root: HTMLElement | null) => void;
  /** Whether the button with the shown value is there. */
  #valueShown = $state(true);
  /** Whether the text field is there. */
  #inputShown = $state(false);
  /** Whether Enter has found that the text is not a number. */
  #wrong = $state(false);
  /** The text that the field had when it opened. */
  #openedWith = "";

  /**
   * `typed` reads the prop of the component, which may change. `onopenchange`
   * is told what holds the field when it opens, and null when it closes.
   */
  constructor(
    typed: () => TypedNumber,
    onopenchange: (root: HTMLElement | null) => void,
  ) {
    this.#typed = typed;
    this.#onopenchange = onopenchange;
  }

  /** Whether the button with the shown value is there. */
  get valueShown(): boolean {
    return this.#valueShown;
  }

  /** Whether the text field is there. */
  get inputShown(): boolean {
    return this.#inputShown;
  }

  /** Whether Enter has found that the text is not a number. */
  get wrong(): boolean {
    return this.#wrong;
  }

  /** Opens the field with the value of now, all of it selected. */
  open(): void {
    const { now, write } = this.#typed();
    this.#inputShown = true;
    // The button goes only once the field has taken the focus from it.
    flushSync();
    this.#openedWith = write(now);
    this.input!.value = this.#openedWith;
    this.input!.focus();
    this.input!.select();
    this.#valueShown = false;
    this.#onopenchange(this.root!);
  }

  /** Takes a key pressed on the shown value, or on the open field and its buttons. */
  onkeydown = (event: KeyboardEvent): void => {
    if (!this.#inputShown) {
      // Or a held Enter would open the field that the same press has closed.
      if (event.key === "Enter" && event.repeat) event.preventDefault();
    } else if (event.key === "Escape" && !event.isComposing) {
      // Neither the menu, nor the window, nor the browser may close anything too.
      event.preventDefault();
      event.stopPropagation();
      this.#closeToValue();
    } else if (event.target === this.input) {
      this.#oninputkeydown(event);
    }
  };

  /**
   * Takes a key pressed in the text field. The window must not get it, where it
   * may have a command of its own; only Space goes on, which plays and pauses.
   */
  #oninputkeydown(event: KeyboardEvent): void {
    // Before Space: the key belongs to the text an input method puts together.
    if (event.isComposing) {
      event.stopPropagation();
      return;
    }
    if (event.code === "Space" && !hasModifier(event)) {
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    if (event.key === "Enter") {
      // Or the same press would click the button that gets the focus.
      event.preventDefault();
      if (!event.repeat) this.#enter();
    } else if (event.key in STEP_KEYS && !hasModifier(event)) {
      // Or the cursor would move to an end of the text.
      event.preventDefault();
      this.#step(STEP_KEYS[event.key]!);
    }
  }

  /** Keeps the focus in the text field while something beside it is pressed. */
  onmousedown = (event: MouseEvent): void => {
    if (this.#inputShown && event.target !== this.input) event.preventDefault();
  };

  /** Takes a change of the typed text. */
  oninput = (): void => {
    this.#wrong = false;
  };

  /**
   * Applies the typed text and closes the field once the focus has left it. It is
   * still there while the focus moves within what the component shows, and while
   * only the window has lost it: then the element stays the active one.
   */
  onfocusout = ({ target, relatedTarget }: FocusEvent): void => {
    if (!this.#inputShown) return;
    if (relatedTarget instanceof Node && this.root!.contains(relatedTarget)) {
      return;
    }
    if (document.activeElement === target) return;
    this.#apply();
    this.#valueShown = true;
    this.#hideInput();
  };

  /**
   * Turns a minus before the text into a plus, and a plus or no sign into a minus.
   * What is selected or where the cursor is stays so, but never on the new sign:
   * digits typed next go behind it.
   */
  changeSign = (): void => {
    const input = this.input!;
    const [sign = ""] = /^\s*[+-]?/.exec(input.value) ?? [];
    const behindSign = (place: number | null) =>
      Math.max((place ?? 0) - sign.length, 0) + 1;
    const start = behindSign(input.selectionStart);
    const end = behindSign(input.selectionEnd);
    const other = sign.endsWith("-") ? "+" : "-";
    input.value = other + input.value.slice(sign.length);
    input.setSelectionRange(start, end);
    this.#wrong = false;
  };

  /** Puts a colon in for what is selected, or at the cursor, which goes behind. */
  insertColon = (): void => {
    const input = this.input!;
    const { selectionStart, selectionEnd, value } = input;
    const start = selectionStart ?? value.length;
    input.setRangeText(":", start, selectionEnd ?? start, "end");
    this.#wrong = false;
  };

  /** Applies the typed text and closes the field, or marks the text as wrong. */
  #enter(): void {
    if (this.#apply()) this.#closeToValue();
    else this.#wrong = true;
  }

  /**
   * Applies the text, unless it is still the one that the field opened with.
   * Returns whether the text is a number.
   */
  #apply(): boolean {
    const text = this.input!.value;
    if (text === this.#openedWith) return true;
    const { parse, set } = this.#typed();
    const parsed = parse(text);
    if (parsed === null) return false;
    set(parsed);
    return true;
  }

  /**
   * Changes the typed number by this many steps, from the one that the setting
   * takes for it to one that it takes too; other text stays as it is.
   */
  #step(steps: number): void {
    const { parse, step, write, nearest = (value) => value } = this.#typed();
    const parsed = parse(this.input!.value);
    if (parsed === null) return;
    this.input!.value = write(nearest(nearest(parsed) + steps * step));
  }

  /** Closes the field, with the focus on the shown value. */
  #closeToValue(): void {
    this.#valueShown = true;
    // The field goes only once the button has taken the focus from it.
    flushSync();
    this.button!.focus();
    this.#hideInput();
  }

  /** Takes the text field away. */
  #hideInput(): void {
    this.#inputShown = false;
    this.#wrong = false;
    this.#onopenchange(null);
  }

  /** Tells that an open field is closed, when it goes with its component. */
  destroy(): void {
    if (this.#inputShown) this.#onopenchange(null);
  }
}
