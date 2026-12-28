import { NewerDataError, type StorageEvents } from "../app-storage.ts";

/** One open connection. */
interface Connection {
  readonly events: StorageEvents;
}

/**
 * The open connections to the data of the FakeAppStorages that share them, and
 * the version of the app that the data belong to, as a browser keeps both for a
 * database.
 */
export class FakeConnections {
  /** The version that opened the data last. */
  #version = 1;
  readonly #open = new Set<Connection>();
  /** What goes on once no connection is open. */
  #waiting: (() => void)[] = [];

  /** How many are open now. */
  get count(): number {
    return this.#open.size;
  }

  /**
   * Waits until this version of the app may have the data, for which a newer one
   * needs every open connection closed; rejects when the data are newer.
   */
  async admit(version: number, { onBlocked }: StorageEvents): Promise<void> {
    if (version < this.#version) {
      const cause = new Error(`The data have version ${this.#version}.`);
      throw new NewerDataError({ cause });
    }
    if (version === this.#version) return;
    for (const { events } of [...this.#open]) events.onNewerVersion?.();
    if (this.count > 0) {
      onBlocked?.();
      await new Promise<void>((resolve) => this.#waiting.push(resolve));
    }
  }

  /** Opens a connection of an admitted version; the function closes it. */
  connect(version: number, events: StorageEvents): () => void {
    this.#version = version;
    const connection = { events };
    this.#open.add(connection);
    return () => {
      this.#open.delete(connection);
      if (this.count > 0) return;
      for (const goOn of this.#waiting) goOn();
      this.#waiting = [];
    };
  }
}
