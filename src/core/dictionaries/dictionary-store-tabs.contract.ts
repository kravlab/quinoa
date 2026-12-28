// What every DictionaryStore must do when several tabs of the app are open
// (DICT-2). Apart from the contract of one tab, which also runs for the store of a
// tab that is not the first one.
import { describe, expect, it, onTestFinished } from "vitest";
import {
  expectMissing,
  findIn,
  importStarDict,
  pickedFiles,
  small,
  type DictionaryStoreHarness,
} from "./dictionary-store-harness.contract.ts";
import { describeRemovingInTabs } from "./dictionary-store-tabs-remove.contract.ts";
import { describeReplacingInTabs } from "./dictionary-store-tabs-replace.contract.ts";
import {
  LookupFailure,
  type DictionaryStore,
  type ImportJob,
} from "./dictionary-store.ts";

/** A storage without dictionaries that several tabs share. */
export interface TabsHarness extends DictionaryStoreHarness {
  /**
   * Gives one more store on the storage, as another tab has it, which is not
   * opened yet. Those given before go on; `visit` ends them all.
   */
  beside(): Promise<DictionaryStore>;
  /** Ends this store as closing its tab does, and resolves once the tab is gone. */
  leave(store: DictionaryStore): Promise<void>;
  /**
   * Starts an import on this open store that never ends by itself, and resolves
   * once it runs. Only `signal` can end it, or the end of a store.
   */
  startEndless(
    store: DictionaryStore,
    signal?: AbortSignal,
  ): Promise<RunningImport>;
}

/** An import that has told a progress. */
export interface RunningImport {
  readonly ended: Promise<unknown>;
}

/** Starts an import and resolves once it runs. */
export async function startImport(
  store: DictionaryStore,
  job: ImportJob,
  signal = new AbortController().signal,
): Promise<RunningImport> {
  let ended!: Promise<unknown>;
  await new Promise<void>((resolve) => {
    ended = store.import(job, { signal, onProgress: () => resolve() });
  });
  return { ended };
}

/** Expects that `ended` rejects as it does without the tab that did the work. */
async function expectLost(ended: Promise<unknown>): Promise<void> {
  const failure = await ended.catch((cause: unknown) => cause);
  expect(failure).toBeInstanceOf(LookupFailure);
  expect(failure).toMatchObject({ reason: "owner-lost" });
}

/** A callback for `open`, and what it is told. */
function listener() {
  let tell!: (cause: unknown) => void;
  const told = new Promise<unknown>((resolve) => (tell = resolve));
  return { tell, told };
}

/** Runs this contract against one implementation; `setup` is called per test. */
export function describeDictionaryStoreTabsContract(
  name: string,
  setup: () => Promise<TabsHarness>,
): void {
  /** A new storage, which is disposed of when the test ends. */
  async function startHarness() {
    const harness = await setup();
    onTestFinished(() => harness.dispose());
    return harness;
  }

  /** An open store that has imported "kept", in the first tab of a new storage. */
  async function start() {
    const harness = await startHarness();
    const first = await harness.visit();
    await first.open();
    await importStarDict(first, "kept", await pickedFiles(harness));
    return { harness, first };
  }

  /** The same with an open store in a second tab. */
  async function startTwo() {
    const { harness, first } = await start();
    const second = await harness.beside();
    await second.open();
    return { harness, first, second };
  }

  describe(`${name} in several tabs`, () => {
    describeRemovingInTabs(startTwo);
    describeReplacingInTabs(startTwo);

    it("lists and finds in each what another one has imported", async () => {
      const { harness, first } = await start();

      const second = await harness.beside();
      const listed = await second.open();

      expect(listed).toEqual({ dictionaries: [small("kept")], damaged: [] });
      for (const store of [first, second]) {
        expect(await findIn(store, "kept", "primary", "ab")).toMatchObject([
          { headword: "ab", kind: "headword" },
        ]);
      }
    });

    it("imports for another tab than the first one, with its progress", async () => {
      const { harness, second } = await startTwo();
      // Three chunks of a StarDict file.
      const files = await pickedFiles(harness, {
        dict: "-".repeat(2 * 1024 * 1024 + 1),
      });
      const told: number[] = [];

      const imported = await importStarDict(second, "a", files, {
        onProgress: (share) => told.push(share),
      });

      expect(imported).toEqual({ ...small("a"), otherImports: ["kept"] });
      expect(told.length).toBeGreaterThan(2);
      expect(told).toEqual(told.toSorted((a, b) => a - b));
      expect(told.at(-1)).toBe(1);
      const third = await harness.beside();
      const { dictionaries } = await third.open();
      expect(dictionaries).toHaveLength(2);
      expect(dictionaries).toContainEqual(small("a"));
      expect(await findIn(third, "a", "primary", "ab")).toHaveLength(1);
    });

    it("imports for one tab after another, in the order they asked", async () => {
      const { harness, first, second } = await startTwo();
      const large = await pickedFiles(harness, {
        dict: "-".repeat(8 * 1024 * 1024),
      });
      const files = await pickedFiles(harness);
      const ended: string[] = [];
      let next: Promise<unknown> | null = null;

      await importStarDict(first, "large", large, {
        onProgress: () =>
          (next ??= importStarDict(second, "a", files).then(() =>
            ended.push("a"),
          )),
      }).then(() => ended.push("large"));
      await next;

      expect(ended).toEqual(["large", "a"]);
    });

    it("cancels an import at once that waits for another tab's (ARCH-23)", async () => {
      const { harness, first, second } = await startTwo();
      const reason = { because: "cancelled" };
      const running = new AbortController();
      const endless = await harness.startEndless(first, running.signal);
      const waiting = new AbortController();

      const ended = importStarDict(second, "a", await pickedFiles(harness), {
        signal: waiting.signal,
      });
      waiting.abort(reason);

      await expect(ended).rejects.toBe(reason);
      running.abort(reason);
      await expect(endless.ended).rejects.toBe(reason);
      const third = await harness.beside();
      expect(await third.open()).toMatchObject({
        dictionaries: [{ id: "kept" }],
        damaged: [],
      });
    });

    it("tells the others when the first one has gone, before their calls reject", async () => {
      const { harness, first } = await start();
      const second = await harness.beside();
      const order: unknown[] = [];
      await second.open((cause) => order.push(["told", cause.reason]));
      const { ended } = await harness.startEndless(second);
      const lost = expectLost(ended.finally(() => order.push("rejected")));

      await harness.leave(first);

      await lost;
      expect(order).toEqual([["told", "owner-lost"], "rejected"]);
      await expectLost(findIn(second, "kept", "primary", "ab"));
      await expectLost(second.remove("kept"));
      const files = await pickedFiles(harness);
      await expectLost(importStarDict(second, "a", files));
      expect(order).toHaveLength(2);
    });

    it("goes on once opened again, with nothing of an import that this ended", async () => {
      const { harness, first, second } = await startTwo();
      const { ended } = await harness.startEndless(second);
      const lost = expectLost(ended);
      await harness.leave(first);
      await lost;

      const listed = await second.open();

      expect(listed).toEqual({ dictionaries: [small("kept")], damaged: [] });
      expect(await findIn(second, "kept", "primary", "ab")).toHaveLength(1);
      const third = await harness.beside();
      expect(await third.open()).toEqual(listed);
    });

    it("rejects a cancelled call with the reason all the same (ARCH-23)", async () => {
      const { harness, first, second } = await startTwo();
      const controller = new AbortController();
      const { signal } = controller;
      const reason = { because: "cancelled" };
      const { ended } = await harness.startEndless(second, signal);

      const left = harness.leave(first);
      controller.abort(reason);

      await expect(ended).rejects.toBe(reason);
      await left;
      const found = findIn(second, "kept", "primary", "ab", signal);
      await expect(found).rejects.toBe(reason);
    });

    it("cancels the imports of a tab that closes, and leaves nothing", async () => {
      const { harness, first, second } = await startTwo();
      const { ended } = await harness.startEndless(second);
      // In a real tab nobody is left who could see it.
      void ended.catch(() => {});

      await harness.leave(second);

      // It gets its turn only after the other one.
      await importStarDict(first, "a", await pickedFiles(harness));
      expect(await findIn(first, "a", "primary", "ab")).toHaveLength(1);
      const third = await harness.beside();
      const { dictionaries, damaged } = await third.open();
      expect(dictionaries.map(({ id }) => id).sort()).toEqual(["a", "kept"]);
      expect(damaged).toEqual([]);
    });

    it("never begins an import whose tab closed while it waited", async () => {
      const { harness, first, second } = await startTwo();
      const running = new AbortController();
      const endless = await harness.startEndless(first, running.signal);
      const files = await pickedFiles(harness);
      const waiting = importStarDict(second, "a", files);
      void waiting.catch(() => {});
      // Answered after the import has got in line.
      await findIn(second, "kept", "primary", "ab");

      await harness.leave(second);

      const third = await harness.beside();
      await third.open();
      const last = importStarDict(third, "last", files);
      running.abort();
      await expect(endless.ended).rejects.toBeDefined();
      await last;
      await expectMissing(first, "a");
      expect(await findIn(first, "last", "primary", "ab")).toHaveLength(1);
    });

    it("crashes in all of them at once, also in one that calls nothing", async () => {
      const harness = await startHarness();
      const [atFirst, atThird] = [listener(), listener()];
      const { store: first, crash } = await harness.visitAndCrash(atFirst.tell);
      await importStarDict(first, "kept", await pickedFiles(harness));
      const second = await harness.beside();
      await second.open();
      const third = await harness.beside();
      await third.open(atThird.tell);
      await crash();

      const failure = findIn(second, "kept", "primary", "ab");

      const crashed = { name: "LookupFailure", reason: "crashed" };
      await expect(failure).rejects.toMatchObject(crashed);
      expect(await atFirst.told).toMatchObject(crashed);
      expect(await atThird.told).toMatchObject(crashed);
      for (const store of [third, first, second]) {
        expect(await store.open()).toMatchObject({
          dictionaries: [{ id: "kept" }],
          damaged: [],
        });
        expect(await findIn(store, "kept", "primary", "ab")).toHaveLength(1);
      }
    });
  });
}
