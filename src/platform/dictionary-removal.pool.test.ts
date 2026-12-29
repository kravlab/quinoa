// What the contract of DictionaryStore cannot see of a removal that fails: how
// far the pool has got with the deletion of the file (DICT-32).
import { describe, expect, it } from "vitest";
import {
  expectMissing,
  importStarDict,
  pickedFiles,
} from "../core/dictionaries/dictionary-store-harness.contract.ts";
import {
  expectNothingUncaught,
  openWithFailingFiles,
  usePool,
} from "./testing/dictionary-pools.ts";
import type { FileFailure } from "./worker/testing/file-failure.ts";

/**
 * A store of a new pool with the dictionary "a", and a function that has its
 * files fail.
 */
async function withFailingFiles() {
  const harness = usePool();
  const store = await harness.visit();
  const failFiles = await openWithFailingFiles(store);
  await importStarDict(store, "a", await pickedFiles(harness));
  return {
    harness,
    store,
    async fail(...failures: FileFailure[]) {
      for (const how of failures) await failFiles(how);
    },
  };
}

/** What the Worker says of a write or a truncation that the browser refused. */
const REFUSED = { name: "InvalidStateError", message: "A fake failure." };

describe("a removal that fails", () => {
  it("keeps as damaged one that cannot be opened again (DICT-20)", async () => {
    const { harness, store, fail } = await withFailingFiles();
    await fail("write", "read");

    await expect(store.remove("a")).rejects.toMatchObject(REFUSED);

    expect(await store.list()).toMatchObject({
      dictionaries: [],
      damaged: [{ id: "a" }],
    });
    expectNothingUncaught(harness);
  });

  // The pool forgets the name of a file before it gives its space back.
  it("takes away a file that the pool has forgotten already", async () => {
    const { harness, store, fail } = await withFailingFiles();
    await fail("truncate");

    await expect(store.remove("a")).rejects.toMatchObject(REFUSED);

    expect(await store.list()).toEqual({ dictionaries: [], damaged: [] });
    await expectMissing(store, "a");
    expectNothingUncaught(harness);
  });

  it("takes away such a file of a damaged dictionary as well", async () => {
    const harness = usePool();
    const first = await harness.visit();
    await first.open();
    await importStarDict(first, "a", await pickedFiles(harness));
    await harness.damage("a");
    const store = await harness.visit();
    const failFiles = await openWithFailingFiles(store);
    expect((await store.list()).damaged).toHaveLength(1);
    await failFiles("truncate");

    await expect(store.remove("a")).rejects.toMatchObject(REFUSED);

    expect(await store.list()).toEqual({ dictionaries: [], damaged: [] });
    expectNothingUncaught(harness);
  });
});
