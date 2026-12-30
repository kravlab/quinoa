import type { AppUpdates } from "../app-updates.ts";
import { createValue } from "../observable.ts";

/**
 * Stands in for the versions of the app in a browser in unit tests. Apps on the
 * same one are like tabs of that browser.
 */
export class FakeAppUpdates implements AppUpdates {
  readonly waiting = createValue(false);
  /** Whether a version is there that a new one can replace. */
  #installed = false;
  readonly #listeners = new Set<() => void>();
  /** What a takeover waits for. */
  #held = Promise.resolve();
  #asked = 0;
  #replacedUnheard = false;
  /** Why `activate` fails; null while it does not. */
  #failure: { readonly cause: unknown } | null = null;
  /** Why `startedReplaced` fails; null while it does not. */
  #startedFailure: { readonly cause: unknown } | null = null;

  /** How often a version that waited was asked to take over. */
  get asked(): number {
    return this.#asked;
  }

  /** Installs the next version, as a browser does in the background. */
  install(): void {
    if (this.#installed) this.waiting.set(true);
    this.#installed = true;
  }

  /** Makes every takeover wait until the function it returns is called. */
  holdTakeovers(): () => void {
    let letGo!: () => void;
    this.#held = new Promise((resolve) => (letGo = resolve));
    return letGo;
  }

  /** Makes every later `activate` reject with `cause`. */
  failActivate(cause: unknown): void {
    this.#failure = { cause };
  }

  /** Lets the version that waits take over. */
  async activate(): Promise<void> {
    if (this.#failure) throw this.#failure.cause;
    if (!this.waiting.get()) return;
    this.#asked += 1;
    await this.#held;
    this.waiting.set(false);
    for (const listener of this.#listeners) listener();
  }

  /** Makes every tab find that its version was replaced before it started. */
  replaceUnheard(): void {
    this.#replacedUnheard = true;
  }

  /** Makes every later `startedReplaced` reject with `cause`. */
  failStartedReplaced(cause: unknown): void {
    this.#startedFailure = { cause };
  }

  /** Whether `replaceUnheard` has been called. */
  async startedReplaced(): Promise<boolean> {
    if (this.#startedFailure) throw this.#startedFailure.cause;
    return this.#replacedUnheard;
  }

  /** Calls `listener` at every later takeover. */
  onTakenOver(listener: () => void): void {
    this.#listeners.add(listener);
  }
}
