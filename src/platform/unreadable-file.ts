// A picked file that cannot be read, such as one deleted before it could be read.
import type { PickedFile } from "../core/file-access.ts";

/**
 * Stands in for a file the browser gave no `File` of, so that it still reaches
 * core under its name and does not fail the pick of the others (OPEN-7).
 */
export class UnreadableFile implements PickedFile {
  /** The name of the handle, with its extension and without a path. */
  readonly name: string;
  /** Unknown without the file, so 0. */
  readonly size = 0;
  /** Why the file cannot be read. */
  readonly cause: unknown;

  /** Takes what is known of the file: its name and why it cannot be read. */
  constructor(name: string, cause: unknown) {
    this.name = name;
    this.cause = cause;
  }

  /** Rejects with the cause, whatever range is asked for. */
  read(): Promise<Uint8Array> {
    return Promise.reject(this.cause);
  }
}
