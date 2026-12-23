import type { PickedFile } from "../file-access.ts";

/** Stands in for a file of the user in unit tests. */
export class FakePickedFile implements PickedFile {
  readonly name: string;
  readonly #bytes: Uint8Array;
  #failure: { readonly cause: unknown } | null = null;

  /** Empty unless the test is about the content. */
  constructor(name: string, bytes: Uint8Array = new Uint8Array()) {
    this.name = name;
    this.#bytes = bytes;
  }

  /** How many bytes it was built with. */
  get size(): number {
    return this.#bytes.length;
  }

  /** From now on the file is like one that was deleted after the pick. */
  makeUnreadable(cause: unknown = new Error("The file is gone.")): void {
    this.#failure = { cause };
  }

  /** Reads from the bytes it was built with. */
  read(offset: number, length: number): Promise<Uint8Array> {
    if (this.#failure) return Promise.reject(this.#failure.cause);
    return Promise.resolve(this.#bytes.slice(offset, offset + length));
  }
}
