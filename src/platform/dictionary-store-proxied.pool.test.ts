// The DictionaryStore of platform in a tab that does not own the pool (DICT-2),
// against the contract that the owner's own store passes as well (QA-2).
import { describeDictionaryStoreContract } from "../core/dictionaries/dictionary-store.contract.ts";
import { expectNothingUncaught } from "./testing/dictionary-pools.ts";
import { startProxiedPool } from "./testing/proxied-pools.ts";

describeDictionaryStoreContract("WorkerDictionaryStore of a second tab", () => {
  const harness = startProxiedPool();
  return Promise.resolve({
    ...harness,
    async dispose() {
      await harness.dispose();
      expectNothingUncaught(harness);
    },
  });
});
