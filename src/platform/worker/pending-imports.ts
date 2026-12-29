// The imports of the dictionary Worker that have not ended, whichever tab has asked
// for them (DICT-2).
import { createImportTurns } from "../../core/dictionaries/import-turns.ts";

/** An import that waits or runs. */
interface PendingImport {
  readonly controller: AbortController;
  readonly ended: Promise<unknown>;
}

/** The import that runs and those that wait. */
export class PendingImports {
  /** By the ids of their dictionaries. */
  readonly #pending = new Map<string, PendingImport>();
  /** Has them run one at a time (DICT-2). */
  readonly #inTurn = createImportTurns();

  /** Whether the import with this id waits or runs. */
  has(id: string): boolean {
    return this.#pending.has(id);
  }

  /** Runs `work`, the import with this id, after those that were asked for before. */
  run<T>(id: string, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const { signal } = controller;
    const ended = this.#inTurn(() => work(signal), signal).finally(() =>
      this.#pending.delete(id),
    );
    this.#pending.set(id, { controller, ended });
    return ended;
  }

  /** Cancels the import with this id, if there is one, and resolves once it has ended. */
  async cancel(id: string): Promise<void> {
    const pending = this.#pending.get(id);
    if (!pending) return;
    pending.controller.abort();
    // How it ended matters only to the call that imports.
    await pending.ended.catch(() => {});
  }

  /**
   * Resolves once none of the imports with these ids waits or runs any more, however
   * they have ended.
   */
  async untilEnded(ids: readonly string[]): Promise<void> {
    await Promise.allSettled(ids.map((id) => this.#pending.get(id)?.ended));
  }
}
