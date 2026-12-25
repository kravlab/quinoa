// The DictionaryStore of platform in a real Worker with a real pool (DICT-1),
// against the contract.
import { describeDictionaryStoreContract } from "../core/dictionaries/dictionary-store.contract.ts";
import {
  expectNothingUncaught,
  startPool,
} from "./testing/dictionary-pools.ts";

describeDictionaryStoreContract("WorkerDictionaryStore", () => {
  const harness = startPool();
  return Promise.resolve({
    ...harness,
    async dispose() {
      await harness.dispose();
      expectNothingUncaught(harness);
    },
  });
});
