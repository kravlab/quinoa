import type { StorageQuota, StorageSpace } from "../storage-quota.ts";
import { hold } from "./fake-app-storage.ts";

/** Stands in for the storage of the origin in unit tests. */
export class FakeStorageQuota implements StorageQuota {
  /** By default empty, with 10 GiB, which no test of the app fills. */
  #space: StorageSpace = { usage: 0, quota: 10 * 1024 ** 3 };
  #granted = true;
  #persisted = false;
  #persistRequests = 0;
  #estimateFailure: { readonly cause: unknown } | null = null;
  #persistFailure: { readonly cause: unknown } | null = null;
  /** What every persist waits for. */
  #held: Promise<void> = Promise.resolve();

  /** How many times `persist` was called, also when it failed. */
  get persistRequests(): number {
    return this.#persistRequests;
  }

  /** Sets what every later `estimate` answers. */
  setSpace(space: StorageSpace): void {
    this.#space = space;
  }

  /** Grants every later `persist`, as the fake does from the start. */
  grantPersist(): void {
    this.#granted = true;
  }

  /** Refuses every later `persist`. */
  refusePersist(): void {
    this.#granted = false;
  }

  /** Makes every later `estimate` reject with `cause`, as a browser might. */
  failEstimate(cause: unknown): void {
    this.#estimateFailure = { cause };
  }

  /** Makes every later `persist` reject with `cause`, as a browser might. */
  failPersist(cause: unknown): void {
    this.#persistFailure = { cause };
  }

  /** Holds up every persist from now on until the returned function is called. */
  holdPersist(): () => void {
    const { held, letGo } = hold();
    this.#held = held;
    return letGo;
  }

  /** Answers what it was set to. */
  async estimate(): Promise<StorageSpace> {
    if (this.#estimateFailure) throw this.#estimateFailure.cause;
    return this.#space;
  }

  /** Answers whether storage is persisted, which once granted it stays. */
  async persist(): Promise<boolean> {
    this.#persistRequests += 1;
    await this.#held;
    if (this.#persistFailure) throw this.#persistFailure.cause;
    this.#persisted ||= this.#granted;
    return this.#persisted;
  }
}
