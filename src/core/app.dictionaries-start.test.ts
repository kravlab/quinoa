// The time at a start until the stored dictionaries are read, through the app
// (POP-12, STORE-19).
import { describe, expect, it } from "vitest";
import { onChange, read } from "./observable.ts";
import { AppHarness, settled } from "./testing/app-harness.ts";
import { clickWord, withWords } from "./testing/clicked-word.ts";
import { FakeDictionaryStore } from "./testing/fake-dictionary-store.ts";
import {
  rowNames,
  tabNames,
  withDictionaries,
} from "./testing/managed-dictionaries.ts";

/** Whether the app knows which dictionaries earlier visits have left. */
const isStoredKnown = ({ app }: AppHarness) =>
  read(app.dictionaries.storedKnown);

describe("the stored dictionaries at a start", () => {
  it("are known once they are listed and have their Tabs", async () => {
    const { harness: first } = await withDictionaries("Czech");
    const { storage, dictionaryStore, idGenerator } = first;
    const letGo = dictionaryStore.holdOpen();
    const second = await withWords({ storage, dictionaryStore, idGenerator });
    clickWord(second, "panic");
    expect(isStoredKnown(second)).toBe(false);
    const changes: unknown[] = [];
    onChange(second.app.dictionaries.storedKnown, (known) =>
      changes.push({ known, rows: rowNames(second), tabs: tabNames(second) }),
    );

    letGo();
    await settled();

    expect(changes).toEqual([
      { known: true, rows: ["Czech"], tabs: ["Czech"] },
    ]);
  });

  it("count as known once the store turns out to be unavailable (STORE-19)", async () => {
    const dictionaryStore = new FakeDictionaryStore();
    dictionaryStore.failOpen(new Error("in use"));
    const harness = new AppHarness({ dictionaryStore });
    const changes: unknown[] = [];
    onChange(harness.app.dictionaries.storedKnown, (known) =>
      changes.push({
        known,
        unavailable: read(harness.app.dictionaries.unavailable),
      }),
    );

    await settled();

    expect(changes).toEqual([{ known: true, unavailable: true }]);
  });
});
