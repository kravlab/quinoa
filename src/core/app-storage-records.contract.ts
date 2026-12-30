// The part of the AppStorage contract about finding and writing records.
import { describe, expect, it } from "vitest";
import {
  SETTINGS_RECORD,
  VIDEO_STATE,
  dictionaryListRecord,
  videoRecord,
  type StartStorage,
} from "./app-storage-harness.contract.ts";
import { APP_SETTINGS_KEY, DICTIONARY_LIST_KEY } from "./records.ts";

/** Defines these tests; `start` gives a storage per test. */
export function describeRecords(start: StartStorage): void {
  describe("records", () => {
    it("finds nothing at first", async () => {
      const connect = await start();
      const { appSettings, videoStates } = await connect();

      expect(await appSettings.find(APP_SETTINGS_KEY)).toBeNull();
      expect(await videoStates.find("v1:a")).toBeNull();
    });

    it("finds what was written, also over another connection", async () => {
      const connect = await start();
      const { appSettings, videoStates } = await connect();

      await appSettings.put(SETTINGS_RECORD);
      await videoStates.put(videoRecord("v1:a"));

      const other = await connect();
      expect(await other.appSettings.find(APP_SETTINGS_KEY)).toEqual(
        SETTINGS_RECORD,
      );
      expect(await other.videoStates.find("v1:a")).toEqual(videoRecord("v1:a"));
    });

    it("finds a Dictionary list that was written, also over another connection (STORE-21)", async () => {
      const connect = await start();
      const { dictionaryList } = await connect();
      expect(await dictionaryList.find(DICTIONARY_LIST_KEY)).toBeNull();

      await dictionaryList.put(dictionaryListRecord());

      const other = await connect();
      expect(await other.dictionaryList.find(DICTIONARY_LIST_KEY)).toEqual(
        dictionaryListRecord(),
      );
    });

    it("replaces the record with the same key: the last writer wins (STORE-12)", async () => {
      const connect = await start();
      const [first, second] = [await connect(), await connect()];
      const older = videoRecord("v1:a", { modifiedAt: 1000 });
      const newer = videoRecord("v1:a", { modifiedAt: 5000 });

      await first.videoStates.put(newer);
      await second.videoStates.put(older);

      expect(await first.videoStates.find("v1:a")).toEqual(older);
    });

    it("keeps records with different keys apart", async () => {
      const connect = await start();
      const { videoStates } = await connect();

      await videoStates.put(videoRecord("v1:a"));
      await videoStates.put(videoRecord("v1:b", { modifiedAt: 7 }));

      expect(await videoStates.find("v1:a")).toEqual(videoRecord("v1:a"));
      expect(await videoStates.find("v1:b")).toEqual(
        videoRecord("v1:b", { modifiedAt: 7 }),
      );
    });

    it("keeps the kinds of records apart, also under one key", async () => {
      const connect = await start();
      const { appSettings, videoStates, dictionaryList } = await connect();

      await appSettings.put({ ...SETTINGS_RECORD, key: "same" });

      expect(await videoStates.find("same")).toBeNull();
      expect(await dictionaryList.find("same")).toBeNull();
    });

    it("applies writes in the order of the calls, seen by the reads after them", async () => {
      const connect = await start();
      const { videoStates } = await connect();

      const before = videoStates.find("v1:a");
      const writes = [1, 2, 3].map((modifiedAt) =>
        videoStates.put(videoRecord("v1:a", { modifiedAt })),
      );
      const after = videoStates.find("v1:a");

      expect(await before).toBeNull();
      expect(await after).toEqual(videoRecord("v1:a", { modifiedAt: 3 }));
      await Promise.all(writes);
    });

    it("stores and gives copies", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      const bytes = new Uint8Array([1, 2, 3]);
      const track = { ...VIDEO_STATE.tracks[1]!, bytes };
      const record = videoRecord("v1:a", {
        content: { ...VIDEO_STATE, tracks: { 1: track, 2: null } },
      });

      const written = videoStates.put(record);
      bytes[0] = 9;
      await written;
      const found = await videoStates.find("v1:a");
      expect(found?.content.tracks[1]?.bytes).toEqual(
        new Uint8Array([1, 2, 3]),
      );
      found!.content.tracks[1]!.bytes[0] = 9;

      const again = await videoStates.find("v1:a");
      expect(again?.content.tracks[1]?.bytes).toEqual(
        new Uint8Array([1, 2, 3]),
      );
    });

    it("moves a record to another key (OPEN-11)", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      const old = videoRecord("v1:a");
      await videoStates.put(old);
      await videoStates.put(videoRecord("v1:b"));
      const { cursor } = await videoStates.changesAfter(null);
      const moved = { ...old, key: "v2:a", modifiedAt: 4000 };

      await videoStates.rekey("v1:a", moved);

      expect(await videoStates.find("v1:a")).toBeNull();
      expect(await videoStates.find("v2:a")).toEqual(moved);
      // No tombstone stays at the old key: the record goes on.
      expect((await videoStates.changesAfter(null)).records).toEqual([
        videoRecord("v1:b"),
        moved,
      ]);
      expect((await videoStates.changesAfter(cursor)).records).toEqual([moved]);
    });

    it("keeps a record that is moved to the key it has", async () => {
      const connect = await start();
      const { videoStates } = await connect();
      await videoStates.put(videoRecord("v1:a"));

      await videoStates.rekey("v1:a", videoRecord("v1:a", { modifiedAt: 2 }));

      expect(await videoStates.find("v1:a")).toEqual(
        videoRecord("v1:a", { modifiedAt: 2 }),
      );
    });

    it("completes what was called before it is closed, and rejects the rest", async () => {
      const connect = await start();
      const { videoStates, close } = await connect();
      const record = videoRecord("v1:a");

      const written = videoStates.put(record);
      close();

      await expect(written).resolves.toBeUndefined();
      await expect(videoStates.find("v1:a")).rejects.toThrow();
      await expect(videoStates.changesAfter(null)).rejects.toThrow();
      await expect(videoStates.put(record)).rejects.toThrow();
      await expect(videoStates.rekey("v1:a", record)).rejects.toThrow();
      await expect(videoStates.applyExternal([])).rejects.toThrow();
      const other = await connect();
      expect(await other.videoStates.find("v1:a")).toEqual(record);
    });
  });
}
