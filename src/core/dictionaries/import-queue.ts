// The imports that wait for their turn or run, one at a time, and their
// cancellation (DICT-7, ARCH-23).
import type { SharedImport } from "../other-tabs.ts";
import type {
  DictionaryStore,
  ImportedDictionary,
  ImportJob,
} from "./dictionary-store.ts";
import type { RecognizedDictionary } from "./recognize-dictionaries.ts";

/** A dictionary to import, with the id of its row and the Hunspell pair. */
export type Import = RecognizedDictionary & Pick<ImportJob, "id" | "hunspell">;

/** What the queue tells; of a cancelled import only the first of these. */
export interface ImportEvents {
  /** What `unsettled` gives has changed; told before what has changed it. */
  unsettledChanged(): void;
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
  /**
   * The imports that wait or run, in their order; one that was cancelled as it ran is
   * among them until the store has let go of it.
   */
  unsettled(): readonly SharedImport[];
}

/** Why core aborts an import: the user cancelled it, or there is no store. */
class ImportCancelled extends Error {}

/** An import that is queued or runs, or of which the store still has something. */
interface Pending {
  readonly one: Import;
  /** What cancels it. */
  readonly controller: AbortController;
  /** How far it has come, from 0 to 1. */
  progress: number;
  /** Whether the store has been asked for it. */
  isRunning: boolean;
}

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
  /** All of them by their ids. */
  const pending = new Map<string, Pending>();
  /** The end of the import queued last, as only one may run at a time. */
  let last = opened;

  /** Takes out an import of which nothing goes on any more. */
  const settle = (id: string) => {
    if (pending.delete(id)) events.unsettledChanged();
  };
  /** Imports one dictionary unless it was cancelled. */
  const run = async (current: Pending) => {
    const { one, controller } = current;
    const { id, format, files, hunspell } = one;
    const { signal } = controller;
    // Cancelled while it waited for its turn.
    if (signal.aborted) return;
    current.isRunning = true;
    try {
      const stored = await store.import(
        { id, format, files, hunspell },
        {
          signal,
          onProgress(share) {
            current.progress = share;
            events.unsettledChanged();
            events.progress(one, share);
          },
        },
      );
      settle(id);
      events.imported(one, stored);
    } catch (cause) {
      settle(id);
      if (!signal.aborted) events.failed(one, cause);
    }
  };

  /** Imports the dictionaries of one pick, unless none of them is left. */
  const runPick = async (pick: readonly Pending[]) => {
    if (pick.every(({ controller }) => controller.signal.aborted)) return;
    await beforePick();
    for (const one of pick) await run(one);
  };

  /** Does what `cancel` of the queue says. */
  const cancel = (id: string) => {
    const found = pending.get(id);
    if (!found || found.controller.signal.aborted) return false;
    if (!found.isRunning) settle(id);
    found.controller.abort(new ImportCancelled());
    return true;
  };

  return {
    add(pick) {
      if (pick.length === 0) return;
      const added = pick.map((one) => ({
        one,
        controller: new AbortController(),
        progress: 0,
        isRunning: false,
      }));
      for (const one of added) pending.set(one.one.id, one);
      events.unsettledChanged();
      last = last.then(() => runPick(added));
    },
    cancel,
    cancelAll() {
      for (const id of pending.keys()) cancel(id);
    },
    unsettled: () =>
      Array.from(pending.values(), ({ one: { id, name }, progress }) => ({
        id,
        name,
        progress,
      })),
  };
}
