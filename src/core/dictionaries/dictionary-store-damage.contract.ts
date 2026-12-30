// The part of the DictionaryStore contract about imported dictionaries whose
// files are damaged later (DICT-20).
import { describe, expect, it } from "vitest";
import {
  expectMissing,
  findIn,
  importStarDict,
  pickedFiles,
  small,
  withKept,
  type StartStore,
} from "./dictionary-store-harness.contract.ts";
import { LookupFailure } from "./dictionary-store.ts";

/** Defines these tests; `open` gives a store per test. */
export function describeDamage(open: StartStore): void {
  describe("a damaged dictionary", () => {
    /** A store, not open yet, that has "kept" and the damaged "hurt". */
    async function withHurt() {
      const { harness, store } = await withKept(open);
      await importStarDict(store, "hurt", await pickedFiles(harness));
      await harness.damage("hurt");
      return { harness, store: await harness.visit() };
    }

    it("is listed apart with the cause, and the others open", async () => {
      const { store } = await withHurt();

      const listed = await store.open();

      expect(listed).toEqual({
        dictionaries: [small("kept")],
        damaged: [{ id: "hurt", cause: expect.any(Error) }],
      });
      expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
      await expectMissing(store, "hurt");
    });

    it("is not told of as another import of a dictionary (DICT-31)", async () => {
      const { harness, store } = await withHurt();
      await store.open();

      const { otherImports } = await importStarDict(
        store,
        "a",
        await pickedFiles(harness),
      );

      expect(otherImports).toEqual(["kept"]);
    });

    it("rejects a search that finds the damage, and the others go on", async () => {
      const { harness, store: first } = await withKept(open);
      await importStarDict(first, "hurt", await pickedFiles(harness));
      const store = await harness.damageForSearch("hurt");

      const failure = await findIn(store, "hurt", "primary", "ab").catch(
        (cause: unknown) => cause,
      );

      expect(failure).toBeInstanceOf(LookupFailure);
      expect(failure).toMatchObject({ reason: "damaged" });
      expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
    });
  });
}
