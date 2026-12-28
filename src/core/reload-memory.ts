// The seam that lets a tab know after a reload why it reloaded (BUILD-15).

/**
 * What this one tab remembers across its reloads, so that a cause that a reload
 * does not take away cannot make it reload forever. Nothing here throws.
 */
export interface ReloadMemory {
  /**
   * Notes that the tab is about to reload for `cause`, a word without spaces.
   * Returns whether it may: false when that cause is noted already since the last
   * `clear`, and also when nothing can be remembered, as the tab would not know it
   * after the reload.
   */
  note(cause: string): boolean;
  /** Forgets every cause. */
  clear(): void;
}
