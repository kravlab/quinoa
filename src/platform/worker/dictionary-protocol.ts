// What the page and the dictionary Worker send each other (ARCH-24). Both sides
// import it, so it uses nothing that only one of them has.
import type {
  DictionaryStore,
  ImportJob,
  StoredArticle,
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

/** A picked file on its way to the Worker, as it was at the pick. */
export interface SentFile {
  readonly file: File;
  readonly name: string;
  readonly size: number;
}

/** An import whose files can be sent. */
export interface SentJob extends Omit<ImportJob, "files"> {
  readonly files: readonly SentFile[];
}

/** What the page can call in the Worker: the arguments and the result. */
export interface DictionaryCalls {
  open: {
    readonly args: PoolPlace;
    readonly result: readonly StoredDictionary[];
  };
  import: { readonly args: SentJob; readonly result: StoredDictionary };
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
  | { readonly type: "uncaught"; readonly error: ErrorData };
