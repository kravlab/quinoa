// What the page and the dictionary Worker send each other (ARCH-24). Both sides
// import it, so it uses nothing that only one of them has.
import type {
  DictionaryStore,
  HunspellPair,
  ImportJob,
  StoredArticle,
  StoredDictionaries,
  StoredDictionary,
} from "../../core/dictionaries/dictionary-store.ts";
import type { ErrorData } from "./error-data.ts";

/** Where the pool of the dictionaries is (DICT-1). */
export interface PoolPlace {
  /** What the pool is registered under in SQLite. */
  readonly poolName: string;
  /** Its directory in the origin private file system. */
  readonly directory: string;
}

/**
 * How long a Worker waits for the files of the pool, in milliseconds, when another
 * one had them before: the browser frees those of a Worker a moment after its end.
 */
export const HANDOVER_MS = 5000;

/** Which pool to open, and how. */
export interface PoolOpening extends PoolPlace {
  /**
   * How long to try again while somebody else has the pool open, in milliseconds;
   * with 0 the first try is the only one.
   */
  readonly waitMs: number;
}

/** What the page asks for when it opens the store. */
export interface StoreOpening extends PoolOpening {
  /**
   * The ids of imports that have failed for this page, but that the pool may have
   * in full: nothing may be left of them.
   */
  readonly unfinished: readonly string[];
}

/** A picked file on its way to the Worker, as it was at the pick. */
export interface SentFile {
  readonly file: File;
  readonly name: string;
  readonly size: number;
}

/** A picked file of which there is nothing to send but why it cannot be read. */
export interface LostFile {
  readonly name: string;
  readonly cause: ErrorData;
}

/** A HunspellPair that can be sent. The import goes on without a lost file. */
export type SentPair = Readonly<
  Record<keyof HunspellPair, SentFile | LostFile>
>;

/** An import whose files can be sent. */
export interface SentJob extends Omit<ImportJob, "files" | "hunspell"> {
  readonly files: readonly SentFile[];
  readonly hunspell?: SentPair | undefined;
}

/** An ImportedDictionary whose failure can be sent. */
export interface SentImport extends StoredDictionary {
  readonly formsFailure?: ErrorData;
}

/** What the Worker holds, with the causes as they can be sent. */
export interface SentDictionaries extends Omit<StoredDictionaries, "damaged"> {
  readonly damaged: readonly {
    readonly id: string;
    readonly cause: ErrorData;
  }[];
}

/** What the page can call in the Worker: the arguments and the result. */
export interface DictionaryCalls {
  open: {
    readonly args: StoreOpening;
    readonly result: SentDictionaries;
  };
  import: { readonly args: SentJob; readonly result: SentImport };
  /**
   * Cancels the import of the dictionary with this id. The result comes once
   * nothing is left of it, also when it was imported by then (ARCH-23).
   */
  cancel: { readonly args: { readonly id: string }; readonly result: void };
  find: {
    readonly args: {
      readonly dictionary: string;
      readonly by: Parameters<DictionaryStore["find"]>[1];
      readonly key: string;
    };
    readonly result: readonly StoredArticle[];
  };
  remove: { readonly args: { readonly id: string }; readonly result: void };
}

/** The name of a call. */
export type CallName = keyof DictionaryCalls;

/** A call by the page. */
export type Request = {
  [Name in CallName]: {
    /** What the replies to it carry, unlike those to any other call. */
    readonly call: number;
    readonly name: Name;
    readonly args: DictionaryCalls[Name]["args"];
  };
}[CallName];

/** The call that comes before all others. */
export type OpenRequest = Extract<Request, { name: "open" }>;

/** What the Worker sends. */
export type Reply =
  | {
      readonly type: "progress";
      readonly call: number;
      readonly share: number;
    }
  | {
      readonly type: "done";
      readonly call: number;
      readonly result: DictionaryCalls[CallName]["result"];
    }
  | {
      readonly type: "failed";
      readonly call: number;
      readonly error: ErrorData;
    }
  /** An error that belongs to no call (ERR-14). */
  | { readonly type: "uncaught"; readonly error: ErrorData }
  /** SQLite crashed, so that nothing this Worker does can be relied on. */
  | { readonly type: "crashed"; readonly error: ErrorData }
  /** The Worker of another tab is gone that did the work for this one (DICT-2). */
  | { readonly type: "owner-lost" };
