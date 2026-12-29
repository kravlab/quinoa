// What every DictionaryStore must do (QA-2). The same suite checks the Worker in
// Chrome and the fake the unit tests use, so that the fake cannot drift from the
// real thing.
//
// It cannot see a file that an import leaves behind in the storage without
// listing it, so the tests of the writer and of the Worker cover that.
import { describe, onTestFinished } from "vitest";
import type {
  DictionaryStoreHarness,
  StartHarness,
  StartStore,
} from "./dictionary-store-harness.contract.ts";
import { describeCancelling } from "./dictionary-store-cancel.contract.ts";
import { describeCrashes } from "./dictionary-store-crash.contract.ts";
import { describeDamage } from "./dictionary-store-damage.contract.ts";
import { describeFailures } from "./dictionary-store-failure.contract.ts";
import { describeFinding } from "./dictionary-store-find.contract.ts";
import { describeForms } from "./dictionary-store-forms.contract.ts";
import { describeImports } from "./dictionary-store-import.contract.ts";
import { describeListing } from "./dictionary-store-list.contract.ts";
import { describeRemoving } from "./dictionary-store-remove.contract.ts";

export type { DictionaryStoreHarness };

/** Runs the contract against one implementation; `setup` is called per test. */
export function describeDictionaryStoreContract(
  name: string,
  setup: () => Promise<DictionaryStoreHarness>,
): void {
  /** One storage per test. */
  const start: StartHarness = async () => {
    const harness = await setup();
    onTestFinished(() => harness.dispose());
    return harness;
  };

  /** A store that is open already. */
  const open: StartStore = async () => {
    const harness = await start();
    const store = await harness.visit();
    await store.open();
    return { harness, store };
  };

  describe(`${name} as DictionaryStore`, () => {
    describeImports(start, open);
    describeFailures(open);
    describeCancelling(open);
    describeFinding(open);
    describeForms(open);
    describeDamage(open);
    describeRemoving(open);
    describeListing(open);
    describeCrashes(start);
  });
}
