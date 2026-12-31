// Whether the Subtitles menu of a UI is open, and which list in it
// (PLAY-13, PLAY-27).
import type { FrameRateSide } from "../../../core/subtitles/frame-rate.ts";
import type { TrackNumber } from "../../../core/subtitles/track-number.ts";

/** An item of a track in the menu that opens a list. */
export type ListItem = "encoding" | FrameRateSide;

/**
 * The open state of the Subtitles menu. It belongs to the whole UI, not
 * to the menu, so that what lies outside the control panel can open the menu.
 */
export class SubtitlesMenuState {
  #open = $state(false);
  /**
   * The open list, one at a time in the whole menu; null when none is. It
   * changes only through the methods, so a list is never open in a closed menu.
   */
  #list = $state.raw<{ track: TrackNumber; item: ListItem } | null>(null);
  /** What holds the field that a value is typed in; null while none is open. */
  #openField = $state.raw<HTMLElement | null>(null);

  /** What holds the field that a value is typed in; null while none is open. */
  get openField(): HTMLElement | null {
    return this.#openField;
  }

  /**
   * Takes what holds a field that has opened, and null once it is closed. An
   * arrow function, so that a component can pass it on as it is.
   */
  setOpenField = (field: HTMLElement | null): void => {
    this.#openField = field;
  };

  /** Whether the menu is open. */
  get open(): boolean {
    return this.#open;
  }

  /** Closing the menu closes its list too. */
  set open(open: boolean) {
    this.#open = open;
    if (!open) this.#list = null;
  }

  /** Whether any list is open. */
  get hasOpenList(): boolean {
    return this.#list !== null;
  }

  /** Closes the open list, whichever it is; the menu stays. */
  closeOpenList(): void {
    this.#list = null;
  }

  /** Whether the list of the `item` of `track` is open. */
  isListOpen(track: TrackNumber, item: ListItem): boolean {
    return this.#list?.track === track && this.#list.item === item;
  }

  /** Opens the menu with the list of the `item` of `track`, closing any other. */
  openList(track: TrackNumber, item: ListItem): void {
    this.#open = true;
    this.#list = { track, item };
  }

  /** Closes the list of the `item` of `track`; any other list stays. */
  closeList(track: TrackNumber, item: ListItem): void {
    if (this.isListOpen(track, item)) this.#list = null;
  }
}
