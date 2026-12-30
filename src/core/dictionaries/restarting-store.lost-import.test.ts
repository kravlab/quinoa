// What happens to an import of a DictionaryStore when the tab closes that did the
// work for it (DICT-20).
import { describe, expect, it, vi } from "vitest";
import { settled } from "../testing/app-harness.ts";
import { inSecondTab } from "../testing/second-tab.ts";
import { starDictFiles } from "../testing/stardict-files.ts";
import { importStarDict } from "./dictionary-store-harness.contract.ts";

describe("an import that the loss of the owner ends", () => {
  it("starts again on the new owner, and its progress never goes back (DICT-20)", async () => {
    const { fake, store, told, replaceOwner } = await inSecondTab();
    const letGo = fake.holdImports(0.9);
    // Three chunks, so that the second try tells lower shares than that.
    const files = starDictFiles({ dict: "-".repeat(2 * 1024 * 1024 + 1) });
    const shares: number[] = [];
    const imported = importStarDict(store, "a", files, {
      onProgress: (share) => shares.push(share),
    });
    await settled();

    const replaced = replaceOwner();
    letGo();
    await replaced;

    expect(await imported).toMatchObject({ id: "a" });
    expect(fake.ids).toEqual(["kept", "a"]);
    // Rising, and none of them twice.
    expect(shares).toEqual([...new Set(shares)].toSorted((a, b) => a - b));
    expect([shares[0], shares.at(-1)]).toEqual([0.9, 1]);
    expect(told).toEqual([]);
  });

  it("rejects with the reason whenever it is cancelled, and is not started again then (ARCH-23)", async () => {
    let starts = 0;
    for (let turns = 0; turns < 60; turns++) {
      const { fake, store, closeOwner } = await inSecondTab();
      fake.holdImports(0.5);
      const startedAborted: boolean[] = [];
      const start = fake.import.bind(fake);
      vi.spyOn(fake, "import").mockImplementation((job, options) => {
        startedAborted.push(options.signal.aborted);
        return start(job, options);
      });
      const controller = new AbortController();
      const { signal } = controller;
      const ended = importStarDict(store, "a", starDictFiles(), { signal });
      const reason = { because: "cancelled" };
      const rejected = expect(ended).rejects.toBe(reason);
      await settled();

      closeOwner();
      for (let turn = 0; turn < turns; turn++) await Promise.resolve();
      controller.abort(reason);

      await rejected;
      expect(startedAborted).not.toContain(true);
      expect(fake.ids).toEqual(["kept"]);
      starts = startedAborted.length;
    }
    // The turns were enough to come to the second try.
    expect(starts).toBe(2);
  });

  it("waits for a repeated search, and rejects when the new owner is lost as well (DICT-20)", async () => {
    const { fake, store, replaceOwner, find } = await inSecondTab();
    const letGo = fake.holdFinds();
    fake.holdImports(0.5);
    const imports = vi.spyOn(fake, "import");
    const found = find();
    const lost = expect(
      importStarDict(store, "a", starDictFiles()),
    ).rejects.toMatchObject({ reason: "owner-lost" });
    await settled();

    await replaceOwner();
    await settled();
    expect(imports).toHaveBeenCalledTimes(1);
    letGo();
    expect(await found).toHaveLength(1);
    await settled();
    expect(imports).toHaveBeenCalledTimes(2);
    await replaceOwner();

    await lost;
    expect(imports).toHaveBeenCalledTimes(2);
  }, 1000);

  it("is not started again when a crash ends it then (DICT-20)", async () => {
    const { fake, store, told, replaceOwner } = await inSecondTab();
    fake.holdImports(0.5);
    const crashed = expect(
      importStarDict(store, "a", starDictFiles()),
    ).rejects.toMatchObject({ reason: "crashed" });
    await settled();
    await replaceOwner();
    await settled();

    fake.crash();

    await crashed;
    expect(told).toEqual([]);
  }, 1000);
});
