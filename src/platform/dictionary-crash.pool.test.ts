// What the contract of DictionaryStore cannot see of a crash: what counts as one
// in the Worker, and how the store gets hold of its pool again.
import { describe, expect, it, vi } from "vitest";
import {
  findIn,
  importStarDict,
  pickedFiles,
  small,
} from "../core/dictionaries/dictionary-store-harness.contract.ts";
import type { DictionaryStore } from "../core/dictionaries/dictionary-store.ts";
import {
  expectNothingUncaught,
  moduleWith,
  openWith,
  usePool,
} from "./testing/dictionary-pools.ts";

/** Why a search of a store fails that is of no use any more. */
const failureOf = (store: DictionaryStore): Promise<unknown> =>
  findIn(store, "a", "primary", "ab").catch((cause: unknown) => cause);

/** What `failureOf` gives after a crash that this error caused. */
const crashBy = (message: string) =>
  expect.objectContaining({
    name: "LookupFailure",
    reason: "crashed",
    cause: expect.objectContaining({
      message: expect.stringContaining(message),
    }),
  });

describe("a crash of the Worker of WorkerDictionaryStore", () => {
  it("is an error event of a Worker that has started", async () => {
    const harness = usePool();
    const store = await harness.visit();
    const script = moduleWith(`onmessage = ({ data: { call } }) => {
      const result = { dictionaries: [], damaged: [] };
      postMessage({ type: "done", call, result });
      throw new Error("broken");
    }`);
    await openWith(script, store);

    expect(await failureOf(store)).toEqual(crashBy("broken"));
    expectNothingUncaught(harness);
  });

  it("is told to `open`'s callback although no call waits for the Worker", async () => {
    const harness = usePool();
    const store = await harness.visit();
    const script = moduleWith(`onmessage = ({ data: { call } }) => {
      const result = { dictionaries: [], damaged: [] };
      postMessage({ type: "done", call, result });
      setTimeout(() => { throw new Error("broken"); });
    }`);
    const told: unknown[] = [];

    await openWith(script, store, (cause) => told.push(cause));

    await vi.waitFor(() => expect(told).toEqual([crashBy("broken")]));
    expectNothingUncaught(harness);
  });

  it("is a trap of SQLite that nothing in the Worker caught", async () => {
    const harness = usePool();
    const store = await harness.visit();
    const script = new URL(
      "./worker/testing/uncaught-trap.ts",
      import.meta.url,
    );
    await openWith(script, store);

    expect(await failureOf(store)).toEqual(crashBy("nobody catches this trap"));
    expectNothingUncaught(harness);
  });

  it("does not make a dictionary a damaged one that is being opened", async () => {
    const harness = usePool();
    const first = await harness.visit();
    await first.open();
    await importStarDict(first, "a", await pickedFiles(harness));
    const store = await harness.visit();
    const script = new URL(
      "./worker/testing/trap-while-opening.ts",
      import.meta.url,
    );

    const opened = openWith(script, store);

    await expect(opened).rejects.toEqual(crashBy("A fake trap."));
    expect(await store.open()).toEqual({
      dictionaries: [small("a")],
      damaged: [],
    });
    expectNothingUncaught(harness);
  });
});

describe("opening WorkerDictionaryStore", () => {
  // As after several tabs reload together: the browser may free the files of the
  // tab that had them later than its lock (BUILD-13).
  it("waits at first until they are free", async () => {
    const harness = usePool();
    const first = await harness.visit();
    await first.open();
    await importStarDict(first, "a", await pickedFiles(harness));
    const store = await harness.visit();
    const release = await harness.makeUnavailable();

    const opened = store.open();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await release();

    expect(await opened).toEqual({ dictionaries: [small("a")], damaged: [] });
    expectNothingUncaught(harness);
  });

  it("waits after a crash until they are free", async () => {
    const harness = usePool();
    const { store, crash } = await harness.visitAndCrash();
    await importStarDict(store, "a", await pickedFiles(harness));
    await crash();
    await expect(findIn(store, "a", "primary", "ab")).rejects.toThrow();
    const release = await harness.makeUnavailable();

    const opened = store.open();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await release();

    expect(await opened).toEqual({ dictionaries: [small("a")], damaged: [] });
    expect(await findIn(store, "a", "primary", "ab")).toHaveLength(1);
    expectNothingUncaught(harness);
  });
});
