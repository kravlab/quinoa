// The unpacking seam of DICT-5: gzip and dictzip, which is gzip as well.

/**
 * Unpacks the one gzip member that `packed` holds, split into chunks at any
 * place. It takes a chunk only when it needs one, so that neither side of a large
 * file is ever held in full.
 *
 * Rejects with DamagedGzip when the input is no such member, ends early or goes
 * on after it, and with the very error of the input when that rejects. What was
 * given before a rejection must not be used.
 */
export type UnpackGzip = (
  packed: AsyncIterable<Uint8Array>,
) => AsyncIterable<Uint8Array>;

/** The input of UnpackGzip is not the intact gzip member it has to be. */
export class DamagedGzip extends Error {
  /** `options.cause` is what the platform reported; it only reaches the log. */
  constructor(options?: ErrorOptions) {
    super("The gzip data is damaged.", options);
    this.name = "DamagedGzip";
  }
}
