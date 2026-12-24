// Whether the Subtitles menu of the desktop UI is open, and which Encoding list
// in it (PLAY-13, PLAY-27).
import type { TrackNumber } from "../../core/subtitles/track-number.ts";

/**
 * The open state of the Subtitles menu. It belongs to the whole desktop UI, not
 * to the menu, so that what lies outside the control panel can open the menu.
 */
export class SubtitlesMenuState {
  #open = $state(false);
  /**
   * The track whose Encoding list is open, one at a time; null when none is. It
   * changes only through the methods, so a list is never open in a closed menu.
   */
  #encodingOf = $state<TrackNumber | null>(null);

  /** Whether the menu is open. */
  get open(): boolean {
    return this.#open;
  }

  /** Closing the menu closes its list too. */
  set open(open: boolean) {
    this.#open = open;
    if (!open) this.#encodingOf = null;
  }

  /** The track whose Encoding list is open; null when none is. */
  get encodingOf(): TrackNumber | null {
    return this.#encodingOf;
  }

  /** Opens the menu with the Encoding list of `track`, closing any other. */
  openEncodingOf(track: TrackNumber): void {
    this.#open = true;
    this.#encodingOf = track;
  }

  /** Closes the list of `track`; the list of another track stays. */
  closeEncodingOf(track: TrackNumber): void {
    if (this.#encodingOf === track) this.#encodingOf = null;
  }
}
