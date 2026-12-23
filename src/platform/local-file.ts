// A picked file of a browser (ARCH-18), whichever way the user picked it.
import type { PickedFile } from "../core/file-access.ts";

/**
 * A `File` as core sees it. The `File` itself is for platform alone: the
 * `<video>` engine plays it without reading it through `read` (ARCH-11).
 */
export class LocalFile implements PickedFile {
  readonly file: File;
  /** The size at the moment of picking. */
  readonly size: number;

  /** Reads nothing yet: a file that is gone shows only in `read`. */
  constructor(file: File) {
    this.file = file;
    // Asked for now, because WebKit looks it up only when first asked: a file
    // deleted by then may count as empty, and `read` would not reject.
    this.size = file.size;
  }

  /** The name with its extension and without a path. */
  get name(): string {
    return this.file.name;
  }

  /** Reads only the asked range from the disk, so a file may be of any size. */
  async read(offset: number, length: number): Promise<Uint8Array> {
    const range = this.file.slice(offset, offset + length);
    return new Uint8Array(await range.arrayBuffer());
  }
}
