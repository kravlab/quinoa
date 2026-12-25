// What every AppStorage must do (QA-2). The same suite checks IndexedDB in Chrome
// and the fake the unit tests use, so that the fake cannot drift from the real
// thing.
//
// It covers neither a full storage nor one that cannot be opened or written: how
// a platform gets there differs, so the tests of each one cover it.
import { describe, onTestFinished } from "vitest";
import type {
  AppStorageHarness,
  StartStorage,
} from "./app-storage-harness.contract.ts";
import { describeChanges } from "./app-storage-changes.contract.ts";
import { describeRecords } from "./app-storage-records.contract.ts";

export type { AppStorageHarness };

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeAppStorageContract(
  name: string,
  setup: () => Promise<AppStorageHarness>,
): void {
  /** One storage per test; its connections are closed before it is removed. */
  const start: StartStorage = async () => {
    const harness = await setup();
    // Runs last: hooks of a test run in the reverse order.
    onTestFinished(() => harness.dispose());
    return async () => {
      const repositories = await harness.storage.open();
      onTestFinished(() => repositories.close());
      return repositories;
    };
  };

  describe(`${name} as AppStorage`, () => {
    describeRecords(start);
    describeChanges(start);
  });
}
