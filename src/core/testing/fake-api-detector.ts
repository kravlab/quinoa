import type { ApiDetector, RequiredApi } from "../start-check.ts";

/** Stands in for the browser in unit tests. */
export class FakeApiDetector implements ApiDetector {
  readonly #missing: ReadonlySet<RequiredApi>;

  /** By default nothing is missing, like a browser that supports Quinoa. */
  constructor(missing: readonly RequiredApi[] = []) {
    this.#missing = new Set(missing);
  }

  /** Answers from the list it was built with. */
  isAvailable(api: RequiredApi): Promise<boolean> {
    return Promise.resolve(!this.#missing.has(api));
  }
}
