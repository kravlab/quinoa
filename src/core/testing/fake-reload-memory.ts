import type { ReloadCause, ReloadMemory } from "../reload-memory.ts";

/**
 * Stands in for what a tab remembers in unit tests. Apps started one after another
 * on the same one are like the pages of one tab that reloads.
 */
export class FakeReloadMemory implements ReloadMemory {
  readonly #causes = new Set<ReloadCause>();
  #usable = true;

  /** Makes it remember nothing more, as a browser does that keeps nothing. */
  makeUnusable(): void {
    this.#usable = false;
  }

  /** Notes the cause, unless it is noted already or nothing can be remembered. */
  note(cause: ReloadCause): boolean {
    if (!this.#usable || this.#causes.has(cause)) return false;
    this.#causes.add(cause);
    return true;
  }

  /** Forgets the causes, but stays unusable if it was made so. */
  clear(): void {
    this.#causes.clear();
  }
}
