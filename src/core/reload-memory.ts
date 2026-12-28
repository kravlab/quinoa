// The seam that lets a tab know after a reload why it reloaded (BUILD-15).

/**
 * What can come back after the reload that it causes, and could so reload the page
 * forever (BUILD-15): data that a newer version of the app has written, a file of the
 * app that cannot be loaded, and a page of a version that was replaced before it
 * started.
 */
export type ReloadCause = "newer-data" | "missing-file" | "replaced-version";

/**
 * What this one tab remembers across its reloads, so that a cause that a reload
 * does not take away cannot make it reload forever. Nothing here throws.
 */
export interface ReloadMemory {
  /**
   * Notes that the tab is about to reload for `cause`. Returns whether it may:
   * false when that cause is noted already since the last `clear`, and also when
   * nothing can be remembered, as the tab would not know it after the reload.
   */
  note(cause: ReloadCause): boolean;
  /** Forgets every cause. */
  clear(): void;
}
