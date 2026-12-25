// The part of the AppStorage contract that a sync will rest on: what changed
// since a cursor, and changes made elsewhere (STORE-5, SEAM-10).
import { describe, expect, it } from "vitest";
import {
  videoRecord,
  videoTombstone,
  type StartStorage,
} from "./app-storage-harness.contract.ts";

/** Defines these tests; `start` gives a storage per test. */
export function describeChanges(start: StartStorage): void {
  describe("changes", () => {
    it("has no changes and no cursor at first", async () => {
      const connect = await start();
      const { videoStates } = await connect();

      expect(await videoStates.changesAfter(null)).toEqual({
        records: [],
        cursor: null,
      });
    });

    // The keys and the modification times are in other orders than the writes.
    it("gives every record, in the order of the changes", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      const records = [
        videoRecord("v1:b", { modifiedAt: 3000 }),
        videoRecord("v1:c", { modifiedAt: 1000 }),
        videoRecord("v1:a", { modifiedAt: 2000 }),
      ];
      for (const record of records) await videoStates.put(record);

      const changes = await videoStates.changesAfter(null);

      expect(changes.records).toEqual(records);
    });

    it("gives only what changed after the cursor", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      await videoStates.put(videoRecord("v1:a"));
      await videoStates.put(videoRecord("v1:b"));
      const { cursor } = await videoStates.changesAfter(null);

      const again = videoRecord("v1:a", { modifiedAt: 1 });
      await videoStates.put(again);
      await videoStates.put(videoRecord("v1:c"));

      const changes = await videoStates.changesAfter(cursor);
      expect(changes.records).toEqual([again, videoRecord("v1:c")]);
      expect(await videoStates.changesAfter(changes.cursor)).toEqual({
        records: [],
        cursor: changes.cursor,
      });
    });

    it("gives a record that changed several times once, as it is now", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      const now = videoRecord("v1:a", { modifiedAt: 3000 });
      await videoStates.put(videoRecord("v1:a"));
      await videoStates.put(videoRecord("v1:b"));
      await videoStates.put(now);

      const { records } = await videoStates.changesAfter(null);

      expect(records).toEqual([videoRecord("v1:b"), now]);
    });

    it("takes over external records it does not have, tombstones too", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      const records = [videoRecord("v1:a"), videoTombstone("v1:b", 500)];

      await videoStates.applyExternal(records);

      expect(await videoStates.find("v1:a")).toEqual(videoRecord("v1:a"));
      expect(await videoStates.find("v1:b")).toBeNull();
      expect((await videoStates.changesAfter(null)).records).toEqual(records);
    });

    it("lets the later change win, and the local one in a tie", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      const local = ["v1:earlier", "v1:tie", "v1:later"].map((key) =>
        videoRecord(key, { modifiedAt: 1000 }),
      );
      for (const record of local) await videoStates.put(record);
      const { cursor } = await videoStates.changesAfter(null);
      const [earlier, tie, later] = [999, 1000, 1001].map((modifiedAt, i) => ({
        ...local[i],
        id: "id of the other device",
        modifiedAt,
      }));

      await videoStates.applyExternal([earlier, tie, later]);

      expect((await videoStates.changesAfter(null)).records).toEqual([
        local[0],
        local[1],
        later,
      ]);
      expect((await videoStates.changesAfter(cursor)).records).toEqual([later]);
    });

    it("takes the content away with an external tombstone (STORE-13)", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      await videoStates.put(videoRecord("v1:a", { modifiedAt: 1000 }));

      await videoStates.applyExternal([videoTombstone("v1:a", 2000)]);

      expect(await videoStates.find("v1:a")).toBeNull();
      expect((await videoStates.changesAfter(null)).records).toEqual([
        videoTombstone("v1:a", 2000),
      ]);
    });
  });
}
