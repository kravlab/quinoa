// The part of the DictionaryStore contract about cancelled imports (DICT-7,
// ARCH-23).
import { describe, expect, it } from "vitest";
import type { StarDictContents } from "../testing/stardict-files.ts";
import {
  expectOnlyKept,
  importStarDict,
  pickedFiles,
  withKept,
  type StartStore,
} from "./dictionary-store-harness.contract.ts";

/** Defines these tests; `open` gives a store per test. */
export function describeCancelling(open: StartStore): void {
  describe("a cancelled import", () => {
    /** Not an Error, so that nothing passes for it by chance. */
    const reason = { because: "cancelled" };

    /**
     * Imports a dictionary "a" beside "kept" and cancels it when its progress is
     * what `when` says.
     */
    async function cancelled(
      when: (share: number) => boolean,
      contents?: StarDictContents,
    ) {
      const opened = await withKept(open);
      const { harness, store } = opened;
      const controller = new AbortController();
      const ended = importStarDict(
        store,
        "a",
        await pickedFiles(harness, contents),
        {
          signal: controller.signal,
          onProgress(share) {
            if (when(share)) controller.abort(reason);
          },
        },
      );
      return { opened, ended };
    }

    it("leaves nothing when its signal has already fired", async () => {
      const opened = await withKept(open);
      const { harness, store } = opened;
      const files = await pickedFiles(harness);
      const controller = new AbortController();
      controller.abort(reason);

      const { signal } = controller;
      const ended = importStarDict(store, "a", files, { signal });

      await expect(ended).rejects.toBe(reason);
      await expectOnlyKept(opened);
    });

    it("leaves nothing when it is cancelled in the middle", async () => {
      const { opened, ended } = await cancelled((share) => share < 1, {
        dict: "-".repeat(2 * 1024 * 1024 + 1),
      });

      await expect(ended).rejects.toBe(reason);
      await expectOnlyKept(opened);
    });

    it("leaves nothing when it is cancelled at the progress 1", async () => {
      const { opened, ended } = await cancelled((share) => share === 1);

      await expect(ended).rejects.toBe(reason);
      await expectOnlyKept(opened);
    });

    // The writer has committed at some of these moments.
    it("leaves nothing when it is cancelled later, but not settled", async () => {
      const { harness, store } = await open();
      const files = await pickedFiles(harness);
      const imported: string[] = [];
      for (let turns = 1; turns <= 10; turns += 1) {
        const id = `after-${turns}`;
        const controller = new AbortController();
        /** What the import resolved or rejected with. */
        let outcome: unknown = null;
        /** Cancels some turns later, and tells whether that was in time. */
        const cancel = async (): Promise<boolean> => {
          for (let turn = 0; turn < turns; turn += 1) await Promise.resolve();
          controller.abort(reason);
          // The turn in which an outcome from before the signal is seen.
          await Promise.resolve();
          return outcome === null;
        };
        let cancelling = Promise.resolve(false);

        const ended = importStarDict(store, id, files, {
          signal: controller.signal,
          onProgress(share) {
            if (share === 1) cancelling = cancel();
          },
        });
        await ended.then(
          () => (outcome = "imported"),
          (cause: unknown) => (outcome = cause),
        );
        const inTime = await cancelling;

        if (inTime) expect(outcome, id).toBe(reason);
        else expect(["imported", reason], id).toContain(outcome);
        if (outcome === "imported") imported.push(id);
      }

      const { dictionaries } = await (await harness.visit()).open();
      expect(dictionaries.map(({ id }) => id).sort()).toEqual(imported.sort());
    });

    // The .ifo is found damaged right after it was read.
    it("rejects with the reason also when the files turn out damaged", async () => {
      const { opened, ended } = await cancelled(() => true, {
        ifo: { bookname: null },
      });

      await expect(ended).rejects.toBe(reason);
      await expectOnlyKept(opened);
    });
  });
}
