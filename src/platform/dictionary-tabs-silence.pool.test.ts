// The DictionaryStore of platform in a second tab, when the news of what the owner
// of the pool has done for it comes late or never (DICT-2).
import { describe, expect, it, vi } from "vitest";
import {
  findIn,
  importStarDict,
  pickedFiles,
  small,
} from "../core/dictionaries/dictionary-store-harness.contract.ts";
import {
  expectNothingUncaught,
  filesOf,
  usePool,
} from "./testing/dictionary-pools.ts";
import { openSilentOwner } from "./testing/tab-workers.ts";

/** A silent owner that has imported "kept", and a second store, not open yet. */
async function start() {
  const harness = usePool();
  const first = await harness.visit();
  const { silence, fail } = await openSilentOwner(first);
  await importStarDict(first, "kept", await pickedFiles(harness));
  const second = await harness.beside();
  return { harness, first, silence, fail, second };
}

describe("a tab whose owner of the pool goes away", () => {
  it.each(["closes", "crashes"])(
    "becomes the owner itself when that one %s before it is open",
    async (how) => {
      const { harness, first, silence, fail, second } = await start();
      const { keptBack } = await silence();
      const told = vi.fn();

      const opened = second.open(told);
      await keptBack;
      if (how === "closes") await harness.leave(first);
      else fail("trap");

      expect(await opened).toEqual({
        dictionaries: [small("kept")],
        damaged: [],
      });
      expect(await findIn(second, "kept", "primary", "ab")).toHaveLength(1);
      expect(told).not.toHaveBeenCalled();
      expectNothingUncaught(harness);
    },
  );

  // The dictionary is complete in the pool then, but its import has failed.
  it("has nothing of an import whose end it was never told", async () => {
    const { harness, first, silence, second } = await start();
    await second.open();
    const { keptBack } = await silence();
    const ended = importStarDict(second, "a", await pickedFiles(harness));
    const lost = expect(ended).rejects.toMatchObject({ reason: "owner-lost" });
    await keptBack;
    await harness.leave(first);
    await lost;

    const listed = await second.open();

    expect(listed).toEqual({ dictionaries: [small("kept")], damaged: [] });
    await harness.close();
    expect(await filesOf(harness.pool)).toHaveLength(1);
    expectNothingUncaught(harness);
  });

  it("can import it again when it opens as soon as it is told of that (DICT-20)", async () => {
    const { harness, first, silence, second } = await start();
    let reopened!: ReturnType<typeof second.open>;
    await second.open(() => {
      reopened = second.open();
    });
    expect(await findIn(second, "kept", "primary", "ab")).toHaveLength(1);
    const { keptBack } = await silence();
    const files = await pickedFiles(harness);
    const ended = importStarDict(second, "a", files);
    const lost = expect(ended).rejects.toMatchObject({ reason: "owner-lost" });
    await keptBack;
    await harness.leave(first);
    // It is told before the import rejects.
    await lost;

    const listed = await reopened;

    expect(listed).toEqual({ dictionaries: [small("kept")], damaged: [] });
    expect(await importStarDict(second, "a", files)).toEqual({
      ...small("a"),
      otherImports: ["kept"],
    });
    expect(await findIn(second, "a", "primary", "ab")).toHaveLength(1);
    expectNothingUncaught(harness);
  });

  it("reports no error of a cancellation that this ended", async () => {
    const { harness, first, silence, second } = await start();
    await second.open();
    const controller = new AbortController();
    const reason = { because: "cancelled" };
    const { ended } = await harness.startEndless(second, controller.signal);
    const rejected = expect(ended).rejects.toBe(reason);
    const { keptBack } = await silence();

    controller.abort(reason);
    await keptBack;
    await harness.leave(first);

    await rejected;
    expectNothingUncaught(harness);
  });
});

describe("a tab whose import ends in the owner's Worker", () => {
  it("does not remove the dictionary before it knows of that end", async () => {
    const { harness, first, silence, second } = await start();
    await second.open();
    const imported = await silence();
    const ended = importStarDict(second, "a", await pickedFiles(harness));
    // It never ends for this tab, as the owner tells nothing.
    void ended.catch(() => {});
    await imported.keptBack;
    const removal = await silence();

    // Either nothing is done, or the owner has done it by then.
    await Promise.race([second.remove("a"), removal.keptBack]);

    expect(await findIn(first, "a", "primary", "ab")).toHaveLength(1);
    expectNothingUncaught(harness);
  });
});
