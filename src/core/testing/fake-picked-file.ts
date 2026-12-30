import type { PickedFile } from "../file-access.ts";
import { hold } from "./fake-app-storage.ts";

/** Stands in for a file of the user in unit tests. */
export class FakePickedFile implements PickedFile {
  readonly name: string;
  readonly #bytes: Uint8Array;
  #failure: { readonly cause: unknown } | null = null;
  /** What every read waits for. */
  #held: Promise<void> = Promise.resolve();
  #reads = 0;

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

  /** How many times it has been read. */
  get reads(): number {
    return this.#reads;
  }

  /** Holds up every read from now on until the returned function is called. */
  holdReads(): () => void {
    const { held, letGo } = hold();
    this.#held = held;
    return letGo;
  }

  /** Reads from the bytes it was built with. */
  async read(offset: number, length: number): Promise<Uint8Array> {
    this.#reads += 1;
    await this.#held;
    if (this.#failure) throw this.#failure.cause;
    return this.#bytes.slice(offset, offset + length);
  }
}
