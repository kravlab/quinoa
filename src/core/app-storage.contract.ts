// What every AppStorage must do (QA-2). The same suite checks IndexedDB in Chrome
// and the fake the unit tests use, so that the fake cannot drift from the real
// thing.
//
// It covers neither a full storage nor one that cannot be opened or written, except
// for newer data: how a platform gets there differs, so the tests of each one
// cover it.
import { describe, onTestFinished } from "vitest";
import type {
  AppStorageHarness,
  Connect,
  StartStorage,
  StartVersions,
} from "./app-storage-harness.contract.ts";
import { describeChanges } from "./app-storage-changes.contract.ts";
import { describeRecords } from "./app-storage-records.contract.ts";
import { describeUpdates } from "./app-storage-updates.contract.ts";
import { describeVersions } from "./app-storage-versions.contract.ts";
import type { AppStorage } from "./app-storage.ts";

export type { AppStorageHarness };

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeAppStorageContract(
  name: string,
  setup: () => Promise<AppStorageHarness>,
): void {
  /** One storage per test; its connections are closed before it is removed. */
  const startVersions: StartVersions = async () => {
    const harness = await setup();
    // Runs last: hooks of a test run in the reverse order.
    onTestFinished(() => harness.dispose());
    /** What opens connections as the version of the app that `storage` is of. */
    const connectTo =
      (storage: AppStorage): Connect =>
      async (events) => {
        const repositories = await storage.open(events);
        onTestFinished(() => repositories.close());
        return repositories;
      };
    return {
      connect: connectTo(harness.storage),
      connectNewer: connectTo(harness.newer),
    };
  };
  /** Gives what opens connections as the current version, on a storage of its own. */
  const start: StartStorage = async () => (await startVersions()).connect;

  describe(`${name} as AppStorage`, () => {
    describeRecords(start);
    describeUpdates(start);
    describeChanges(start);
    describeVersions(startVersions);
  });
}
