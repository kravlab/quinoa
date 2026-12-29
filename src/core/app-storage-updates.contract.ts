// The part of the AppStorage contract about changing a record as it is stored,
// in one transaction (STORE-22).
import { describe, expect, it } from "vitest";
import {
  dictionaryListRecord,
  type StartStorage,
} from "./app-storage-harness.contract.ts";
import {
  DICTIONARY_LIST_KEY,
  type DictionaryListContent,
  type LiveRecord,
} from "./records.ts";

type ListRecord = LiveRecord<DictionaryListContent>;

/** A change that adds the dictionary `id` at the end, also to no list. */
const adding = (id: string) => (current: ListRecord | null) =>
  dictionaryListRecord({
    content: {
      dictionaries: [
        ...(current?.content.dictionaries ?? []),
        { id, enabled: true, damaged: false },
      ],
    },
  });

/** The ids of the dictionaries in `record`, in their order. */
const idsIn = (record: ListRecord | null) =>
  record?.content.dictionaries.map(({ id }) => id);

/** Defines these tests; `start` gives a storage per test. */
export function describeUpdates(start: StartStorage): void {
  describe("updates (STORE-22)", () => {
    it("writes the first record when there is none", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();
      const seen: unknown[] = [];

      const stored = await dictionaryList.update(
        DICTIONARY_LIST_KEY,
        (current) => {
          seen.push(current);
          return dictionaryListRecord();
        },
      );

      expect(seen).toEqual([null]);
      expect(stored).toEqual(dictionaryListRecord());
      expect(await dictionaryList.find(DICTIONARY_LIST_KEY)).toEqual(stored);
    });

    it("changes the record that is there", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();
      await dictionaryList.put(adding("a")(null));

      const stored = await dictionaryList.update(
        DICTIONARY_LIST_KEY,
        adding("b"),
      );

      expect(idsIn(stored)).toEqual(["a", "b"]);
      expect(await dictionaryList.find(DICTIONARY_LIST_KEY)).toEqual(stored);
    });

    it("loses no change of two connections at the same time", async () => {
      const connect = await start();
      const lists = [await connect(), await connect()].map(
        ({ dictionaryList }) => dictionaryList,
      );
      const ids = Array.from({ length: 40 }, (_, i) => `dictionary ${i}`);

      const stored = await Promise.all(
        ids.map((id, i) =>
          lists[i % 2].update(DICTIONARY_LIST_KEY, adding(id)),
        ),
      );

      const list = idsIn(await lists[0].find(DICTIONARY_LIST_KEY));
      expect(list?.toSorted()).toEqual(ids.toSorted());
      // Each was told what its own change has made of those before it.
      for (const [i, record] of stored.entries()) {
        const own = idsIn(record)!;
        expect(own).toEqual(list!.slice(0, own.length));
        expect(own.at(-1)).toBe(ids[i]);
      }
    });

    it("takes a tombstone for no record, and writes in its place", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();
      const { id, key, schemaVersion, modifiedAt } = dictionaryListRecord();
      await dictionaryList.applyExternal([
        { id, key, schemaVersion, modifiedAt, deleted: true },
      ]);
      const seen: unknown[] = [];

      await dictionaryList.update(DICTIONARY_LIST_KEY, (current) => {
        seen.push(current);
        return adding("a")(current);
      });

      expect(seen).toEqual([null]);
      expect(idsIn(await dictionaryList.find(DICTIONARY_LIST_KEY))).toEqual([
        "a",
      ]);
    });

    it("takes and gives copies", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();
      await dictionaryList.put(dictionaryListRecord());
      /** Changes `record` in place, which must not reach what is stored. */
      const rename = (record: ListRecord) =>
        Object.assign(record.content.dictionaries[0], { id: "changed later" });
      const given: ListRecord[] = [];
      const made = adding("a")(dictionaryListRecord());

      const stored = await dictionaryList.update(
        DICTIONARY_LIST_KEY,
        (current) => {
          given.push(current!);
          return made;
        },
      );
      rename(given[0]);
      rename(made);
      expect(stored).toEqual(adding("a")(dictionaryListRecord()));
      rename(stored);

      expect(await dictionaryList.find(DICTIONARY_LIST_KEY)).toEqual(
        adding("a")(dictionaryListRecord()),
      );
    });

    it("writes nothing when the change throws, and rejects with that", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();
      await dictionaryList.put(dictionaryListRecord());
      const { cursor } = await dictionaryList.changesAfter(null);
      const cause = new Error("cannot change");

      const updated = dictionaryList.update(DICTIONARY_LIST_KEY, (current) => {
        // What it was given is a copy, also when nothing is written.
        Object.assign(current!.content.dictionaries[0], { id: "changed" });
        throw cause;
      });

      await expect(updated).rejects.toBe(cause);
      expect(await dictionaryList.find(DICTIONARY_LIST_KEY)).toEqual(
        dictionaryListRecord(),
      );
      expect(await dictionaryList.changesAfter(cursor)).toEqual({
        records: [],
        cursor,
      });
    });

    it("is a change that a reader of changes gets", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();
      await dictionaryList.put(dictionaryListRecord());
      const { cursor } = await dictionaryList.changesAfter(null);

      const stored = await dictionaryList.update(
        DICTIONARY_LIST_KEY,
        adding("a"),
      );

      expect((await dictionaryList.changesAfter(cursor)).records).toEqual([
        stored,
      ]);
    });

    it("takes effect in the order of the calls, seen by the reads after it", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();

      const calls = [
        dictionaryList.put(adding("a")(null)),
        dictionaryList.update(DICTIONARY_LIST_KEY, adding("b")),
        dictionaryList.update(DICTIONARY_LIST_KEY, adding("c")),
      ];
      const found = dictionaryList.find(DICTIONARY_LIST_KEY);

      expect(idsIn(await found)).toEqual(["a", "b", "c"]);
      await Promise.all(calls);
    });

    it("completes what was called before it is closed, and rejects the rest", async () => {
      const connect = await start();
      const { dictionaryList, close } = await connect();

      const updated = dictionaryList.update(DICTIONARY_LIST_KEY, adding("a"));
      close();

      expect(idsIn(await updated)).toEqual(["a"]);
      await expect(
        dictionaryList.update(DICTIONARY_LIST_KEY, adding("b")),
      ).rejects.toThrow();
      const other = await connect();
      expect(
        idsIn(await other.dictionaryList.find(DICTIONARY_LIST_KEY)),
      ).toEqual(["a"]);
    });
  });
}
