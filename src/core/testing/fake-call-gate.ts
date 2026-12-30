import { hold } from "./fake-app-storage.ts";

/** What a test makes of every later call of one kind to a fake. */
export class FakeCallGate {
  #failure: { readonly cause: unknown } | null = null;
  /** What the calls wait for. */
  #held: Promise<void> | null = null;

  /** Makes every later call reject with `cause`. */
  fail(cause: unknown): void {
    this.#failure = { cause };
  }

  /** Ends the failure, but no holding. */
  restore(): void {
    this.#failure = null;
  }

  /**
   * Holds every later call, also one that is to fail, until the returned function
   * lets them all go and ends the holding.
   */
  hold(): () => void {
    const { held, letGo } = hold();
    this.#held = held;
    return () => {
      this.#held = null;
      letGo();
    };
  }

  /** Throws the cause when the calls are to fail. */
  throwIfFailing(): void {
    if (this.#failure) throw this.#failure.cause;
  }

  /** Resolves when a call may go on, and rejects when it is to fail. */
  async pass(): Promise<void> {
    await this.#held;
    this.throwIfFailing();
  }
}
