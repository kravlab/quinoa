// How much of the video area is covered by what lies over its edges, which the
// subtitles keep clear of (PLAY-11, ERR-8).
import type { PanelTimer } from "./panel-timer.svelte.ts";

/**
 * The covered heights, in px. The UI binds the two sizes to its elements, with
 * `bind:borderBoxSize`.
 */
export class CoveredEdges {
  /** The size of what holds the panel, whose height follows the window's width. */
  panelSize = $state.raw<ResizeObserverSize[]>();
  /** The size of the stack of Notices, which has its padding also when empty. */
  noticesSize = $state.raw<ResizeObserverSize[]>();

  readonly #panel: Pick<PanelTimer, "shown">;
  readonly #hasNotice: () => boolean;

  /**
   * How much the panel covers. The subtitles stay above it while it is shown
   * (PLAY-11).
   */
  readonly bottom = $derived.by(() =>
    this.#panel.shown ? (this.panelSize?.[0]?.blockSize ?? 0) : 0,
  );

  /**
   * How much the stack covers. Track 2 and the Subtitles menu stay below it while
   * a Notice is shown (ERR-8). The inline playback failure is no Notice.
   */
  readonly top = $derived.by(() =>
    this.#hasNotice() ? (this.noticesSize?.[0]?.blockSize ?? 0) : 0,
  );

  /** `hasNotice` tells whether a Notice is on the screen; it reads state. */
  constructor(panel: Pick<PanelTimer, "shown">, hasNotice: () => boolean) {
    this.#panel = panel;
    this.#hasNotice = hasNotice;
  }
}
