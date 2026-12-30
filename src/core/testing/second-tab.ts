import { createRestartingStore } from "../dictionaries/restarting-store.ts";
import { FakeDictionaryPool } from "./fake-dictionary-pool.ts";
import { FakeDictionaryStore } from "./fake-dictionary-store.ts";
import { starDictFiles } from "./stardict-files.ts";

/**
 * An open store that restarts, over the fake of a second tab, while the first one
 * owns the pool with the dictionary "kept" (DICT-2).
 */
export async function inSecondTab() {
  const pool = new FakeDictionaryPool();
  let owner = new FakeDictionaryStore(pool);
  await owner.open();
  await owner.import(
    { id: "kept", format: "stardict", files: starDictFiles() },
    { signal: new AbortController().signal, onProgress() {} },
  );
  const fake = new FakeDictionaryStore(pool);
  const told: unknown[] = [];
  const store = createRestartingStore({
    store: fake,
    onCrash: (cause) => told.push(cause),
  });
  await store.open();
  return {
    fake,
    store,
    /** What `onCrash` was told. */
    told,
    /** Closes the tab that owns the pool, so that this one becomes the owner. */
    closeOwner: () => owner.close(),
    /**
     * The same, or a crash for all tabs, but one more tab becomes the owner, which
     * can close as well.
     */
    async replaceOwner(how: "loss" | "crash" = "loss") {
      const letGo = fake.holdOpen();
      if (how === "loss") owner.close();
      else fake.crash();
      owner = new FakeDictionaryStore(pool);
      await owner.open();
      letGo();
    },
    /** Searches "kept" for the word it has. */
    find: (signal = new AbortController().signal) =>
      store.find("kept", "primary", "ab", signal),
  };
}
