// The seam of BUILD-10 to BUILD-13: a new version of the app that the browser has
// downloaded, and the change to it.
import type { Observable } from "./observable.ts";

/**
 * The versions of the app in this browser. The first one that it installs is no
 * new version: nobody uses an older one. Where nothing can be installed, there is
 * just never a new version.
 */
export interface AppUpdates {
  /** Whether a new version is installed and waits until it may take over. */
  readonly waiting: Observable<boolean>;
  /**
   * Lets the version that waits take over, in every tab. Resolves once it has, or
   * at once when none waits, whatever `waiting` has told so far. Rejects when the
   * browser does not say whether one waits.
   */
  activate(): Promise<void>;
  /**
   * Calls `listener` each time a new version has taken over, whichever tab asked for
   * it; returns the function that ends it. The page still runs the old version, whose
   * files may be gone, and must reload.
   */
  onTakenOver(listener: () => void): () => void;
  /**
   * Whether this page runs a version that had been replaced before it started, of
   * which `onTakenOver` tells nothing. It never rejects: false when the browser does
   * not say.
   */
  startedReplaced(): Promise<boolean>;
}
