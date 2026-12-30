// The fullscreen seam of PLAY-5: how the app takes over the whole screen.
import type { Observable } from "./observable.ts";

/** Fullscreen of the app, when the browser provides it. */
export interface Fullscreen {
  /** false when the browser provides no fullscreen; then nobody enters it. */
  readonly available: boolean;
  /**
   * Whether the app is in fullscreen. It also follows the user who leaves it
   * without the app, as the browser lets them do at any time.
   */
  readonly active: Observable<boolean>;
  /**
   * Resolves once `active` is true; does nothing when it already is. A browser
   * allows it only during a user gesture, so it is called in the handler of one,
   * with nothing awaited before, and it rejects when the browser refuses.
   */
  enter(): Promise<void>;
  /** Resolves once `active` is false; does nothing when it already is. */
  leave(): Promise<void>;
}
