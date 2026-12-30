// A store of dictionaries that does not open, through the app (STORE-19).
import { describe, expect, it, vi } from "vitest";
import { read } from "./observable.ts";
import type { StorageSpace } from "./storage-quota.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { FakeDictionaryStore } from "./testing/fake-dictionary-store.ts";
import { dictionaryNamed } from "./testing/picked-dictionaries.ts";

/** What keeps the store from opening. */
const CAUSE = new Error("in use");

/** The app at its start, before it is known that its store does not open. */
function withoutStore(): AppHarness {
  const dictionaryStore = new FakeDictionaryStore();
  dictionaryStore.failOpen(CAUSE);
  return new AppHarness({ dictionaryStore });
}

/** The app while its store is still opening, and what makes that fail. */
function whileOpening() {
  const dictionaryStore = new FakeDictionaryStore();
  let failOpening!: () => void;
  const opening = new Promise<never>((_, reject) => {
    failOpening = () => reject(CAUSE);
  });
  vi.spyOn(dictionaryStore, "open").mockReturnValue(opening);
  return { harness: new AppHarness({ dictionaryStore }), failOpening };
}

/** Whether the app says that there are no dictionaries. */
const isUnavailable = ({ app }: AppHarness) =>
  read(app.dictionaries.unavailable);

describe("a dictionary store that does not open", () => {
  it("is logged and shown in place, without a Notice (STORE-19)", async () => {
    const harness = withoutStore();
    expect(isUnavailable(harness)).toBe(false);

    await settled();

    expect(isUnavailable(harness)).toBe(true);
    expect(harness.dictionaries).toEqual([]);
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toEqual([
      { code: "dict.unavailable", level: "error", params: {}, cause: CAUSE },
    ]);
  });

  it("drops what was picked before that was known", async () => {
    const { harness, failOpening } = whileOpening();
    await harness.importDictionaries(
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two").slice(1),
    );
    expect(harness.dictionaries).toMatchObject([
      { name: "one", state: "importing", progress: 0 },
      { name: "two", state: "failed" },
    ]);

    failOpening();
    await settled();

    expect(harness.dictionaries).toEqual([]);
    // The Notice about the failed one had its row to act on.
    expect(harness.notices).toEqual([]);
    expect(harness.logger.entries).toMatchObject([
      { code: "dict.import-failed" },
      { code: "dict.unavailable" },
    ]);
  });

  it("shows no dialog for dict.import", async () => {
    const harness = withoutStore();
    await settled();

    await harness.importDictionaries(...dictionaryNamed("one", "One"));

    expect(harness.fileAccess.dialogsShown).toBe(0);
    expect(harness.dictionaries).toEqual([]);
  });

  it("does nothing with a pick from a dialog that was open by then", async () => {
    const { harness, failOpening } = whileOpening();
    const choose = harness.fileAccess.nextPickPending();
    harness.app.commands.run({ id: "dict.import" });
    failOpening();
    await settled();

    choose([
      ...dictionaryNamed("one", "One"),
      ...dictionaryNamed("two", "Two").slice(1),
    ]);
    await settled();

    expect(harness.dictionaries).toEqual([]);
    expect(harness.notices).toEqual([]);
  });

  it.each([
    { room: "enough", quota: 10_000 },
    { room: "too little", quota: 0 },
  ])(
    "does nothing with a pick that turns out to have $room space by then",
    async ({ quota }) => {
      const { harness, failOpening } = whileOpening();
      let answer!: (space: StorageSpace) => void;
      vi.spyOn(harness.storageQuota, "estimate").mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        }),
      );
      await harness.importDictionaries(...dictionaryNamed("one", "One"));
      failOpening();
      await settled();

      answer({ usage: 0, quota });
      await settled();

      expect(harness.dictionaries).toEqual([]);
      expect(harness.notices).toEqual([]);
      expect(harness.logger.entries).toMatchObject([
        { code: "dict.unavailable" },
      ]);
    },
  );
});
