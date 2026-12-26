// The imports that wait for their turn or run, one at a time, and their
// cancellation (DICT-7, ARCH-23).
import type {
  DictionaryStore,
  ImportedDictionary,
  ImportJob,
} from "./dictionary-store.ts";
import type { RecognizedDictionary } from "./recognize-dictionaries.ts";

/** A dictionary to import, with the id of its row and the Hunspell pair. */
export type Import = RecognizedDictionary & Pick<ImportJob, "id" | "hunspell">;

/** What the queue tells about an import, but never about a cancelled one. */
export interface ImportEvents {
  /** It has come as far as `share`, from 0 to 1. */
  progress(one: Import, share: number): void;
  /** The store has it, as `stored`. */
  imported(one: Import, stored: ImportedDictionary): void;
  /** Nothing is left of it, because of `cause`. */
  failed(one: Import, cause: unknown): void;
}

/** The queue of imports. */
export interface ImportQueue {
  /** Imports the dictionaries of one pick after all those added before. */
  add(pick: readonly Import[]): void;
  /**
   * Takes the import with this id out of the queue, or aborts it when it runs;
   * false when there is none.
   */
  cancel(id: string): boolean;
  /** The same for all of them. */
  cancelAll(): void;
}

/** Why core aborts an import: the user cancelled it, or there is no store. */
class ImportCancelled extends Error {}

/** A queue of imports into `store`. */
export function createImportQueue({
  store,
  opened,
  beforePick,
  events,
}: {
  store: DictionaryStore;
  /** What the first import waits for; it never rejects. */
  opened: Promise<void>;
  /**
   * What the imports of each pick wait for at their turn; it never rejects. It is
   * not called for a pick whose imports are all cancelled by then.
   */
  beforePick: () => Promise<void>;
  events: ImportEvents;
}): ImportQueue {
  /** What cancels each import that is queued or runs, by its id. */
  const pending = new Map<string, AbortController>();
  /** The end of the import queued last, as only one may run at a time. */
  let last = opened;

  /** Imports one dictionary unless it was cancelled. */
  const run = async (one: Import, signal: AbortSignal) => {
    const { id, format, files, hunspell } = one;
    // Cancelled while it waited for its turn.
    if (signal.aborted) return;
    try {
      const stored = await store.import(
        { id, format, files, hunspell },
        { signal, onProgress: (share) => events.progress(one, share) },
      );
      events.imported(one, stored);
    } catch (cause) {
      if (!signal.aborted) events.failed(one, cause);
    } finally {
      pending.delete(id);
    }
  };

  /** Imports the dictionaries of one pick, unless none of them is left. */
  const runPick = async (
    pick: readonly { readonly one: Import; readonly signal: AbortSignal }[],
  ) => {
    if (pick.every(({ signal }) => signal.aborted)) return;
    await beforePick();
    for (const { one, signal } of pick) await run(one, signal);
  };

  return {
    add(pick) {
      const cancellable = pick.map((one) => {
        const controller = new AbortController();
        pending.set(one.id, controller);
        return { one, signal: controller.signal };
      });
      last = last.then(() => runPick(cancellable));
    },
    cancel(id) {
      const controller = pending.get(id);
      if (!controller) return false;
      pending.delete(id);
      controller.abort(new ImportCancelled());
      return true;
    },
    cancelAll() {
      for (const controller of pending.values()) {
        controller.abort(new ImportCancelled());
      }
      pending.clear();
    },
  };
}
