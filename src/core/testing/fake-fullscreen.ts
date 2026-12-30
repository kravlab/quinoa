import type { Fullscreen } from "../fullscreen.ts";
import { createValue, type Observable } from "../observable.ts";

/** Stands in for the fullscreen of the browser in unit tests. */
export class FakeFullscreen implements Fullscreen {
  readonly available: boolean;
  readonly #active = createValue(false);

  /** Why `enter` is refused; null while it is not. */
  #refusal: { readonly cause: unknown } | null = null;

  /** By default there is fullscreen, as in a browser that provides it. */
  constructor({ available = true }: { available?: boolean } = {}) {
    this.available = available;
  }

  /** Makes every later `enter` reject with `cause`, as a browser may refuse. */
  refuseEnter(cause: unknown): void {
    this.#refusal = { cause };
  }

  /** Whether the app is in fullscreen. */
  get active(): Observable<boolean> {
    return this.#active;
  }

  /**
   * Active at once, so that a test sees whether it was called in time. Without
   * fullscreen it rejects, so that a caller that does not ask first is noticed.
   */
  enter(): Promise<void> {
    if (!this.available) {
      return Promise.reject(new Error("No fullscreen here."));
    }
    if (this.#refusal) return Promise.reject(this.#refusal.cause);
    this.#active.set(true);
    return Promise.resolve();
  }

  /** Leaves at once, and does nothing when not in fullscreen. */
  leave(): Promise<void> {
    this.#active.set(false);
    return Promise.resolve();
  }

  /** Leaves as the user does, without the app. */
  leaveFromOutside(): void {
    this.#active.set(false);
  }
}
