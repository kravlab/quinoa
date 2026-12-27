import type { AppInstaller } from "../app-installer.ts";
import { createValue, type Observable } from "../observable.ts";

/** Stands in for the installation by the browser in unit tests. */
export class FakeAppInstaller implements AppInstaller {
  readonly #available = createValue(false);

  readonly #listeners = new Set<() => void>();
  #prompts = 0;
  /** Why `prompt` is refused; null while it is not. */
  #refusal: { readonly cause: unknown } | null = null;

  /** How often the user was asked whether to install the app. */
  get prompts(): number {
    return this.#prompts;
  }

  /** Whether there is an offer. */
  get available(): Observable<boolean> {
    return this.#available;
  }

  /** Offers to install the app, as a browser does after the start of the app. */
  offer(): void {
    this.#available.set(true);
  }

  /** Makes every later `prompt` with an offer reject with `cause`. */
  refusePrompt(cause: unknown): void {
    this.#refusal = { cause };
  }

  /** Installs the app as the user does, with or without an offer. */
  install(): void {
    this.#available.set(false);
    for (const listener of this.#listeners) listener();
  }

  /**
   * Uses the offer, if there is one. Counted before it returns, so that a test sees
   * whether it was called in time.
   */
  async prompt(): Promise<void> {
    if (!this.#available.get()) return;
    this.#available.set(false);
    if (this.#refusal) throw this.#refusal.cause;
    this.#prompts += 1;
  }

  /** Calls `listener` at every later `install`. */
  onInstalled(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
}
