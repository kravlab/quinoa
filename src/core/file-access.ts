// The file seam of ARCH-18: how the user's files reach core.

/** A file the user picked. Its content is read only through `read`. */
export interface PickedFile {
  readonly name: string;
  /** In bytes. */
  readonly size: number;
  /**
   * The bytes from `offset` on, `length` of them or as many as the file still
   * has there. Rejects when the file can no longer be read.
   */
  read(offset: number, length: number): Promise<Uint8Array>;
}

/**
 * Lets the user pick files.
 *
 * Reopening a remembered file can be added as another method, with the outcomes
 * file, "permission needed" and "pick again", without changing `pick` (SEAM-9).
 */
export interface FileAccess {
  /**
   * Shows one dialog that takes several files at once (OPEN-1). Resolves to them
   * in the order the dialog gives, or to none when the user closes it without a
   * choice. A file that can no longer be read is given all the same, with its
   * name, size 0 and a `read` that rejects.
   */
  pick(): Promise<readonly PickedFile[]>;
  /**
   * Shows one dialog that takes one file (PLAY-27). Resolves to it, or to null
   * when the user closes the dialog without a choice. A file that can no longer
   * be read is given as `pick` gives it.
   */
  pickOne(): Promise<PickedFile | null>;
}
