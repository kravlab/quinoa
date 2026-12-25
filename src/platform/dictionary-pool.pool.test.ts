// What the contract of DictionaryStore cannot see: the files that the store of
// platform leaves in its pool, and those it finds there (DICT-7, DICT-8).
import { describe, expect, it, onTestFinished } from "vitest";
import { importStarDict } from "../core/dictionaries/dictionary-store-harness.contract.ts";
import {
  idxRecord,
  starDictFiles,
  type StarDictContents,
} from "../core/testing/stardict-files.ts";
import {
  expectNothingUncaught,
  filesOf,
  NAME_BYTES,
  openWith,
  usePool,
  type PoolHarness,
} from "./testing/dictionary-pools.ts";

/** The files of a StarDict dictionary as the user picks them. */
async function picked(harness: PoolHarness, contents?: StarDictContents) {
  const files = [];
  for (const file of starDictFiles(contents)) {
    const content = await file.read(0, file.size);
    files.push(harness.pickedFile(file.name, content));
  }
  return files;
}

/** A dictionary with this many articles of 1 MiB. */
function large(articles: number): StarDictContents {
  const size = 1024 * 1024;
  let idx = "";
  for (let index = 0; index < articles; index += 1) {
    idx += idxRecord(`word ${index}`, index * size, size);
  }
  const dict = "-".repeat(articles * size);
  return { ifo: { wordcount: `${articles}` }, idx, dict };
}

/** An open store of a new pool. */
async function openPool() {
  const harness = usePool();
  const store = await harness.visit();
  await store.open();
  return { harness, store };
}

describe("the pool of WorkerDictionaryStore", () => {
  it("has one used file per dictionary, and none of a failed import", async () => {
    const { harness, store } = await openPool();
    await importStarDict(store, "kept", await picked(harness));
    const damaged = await picked(harness, { ifo: { wordcount: "2" } });

    await expect(importStarDict(store, "a", damaged)).rejects.toThrow();

    await harness.close();
    expect(await filesOf(harness.pool)).toHaveLength(1);
  });

  // At the progress 1 the Worker commits before it hears of the cancellation.
  it.each([
    { when: "in the middle", from: 0.5 },
    { when: "after the last article", from: 1 },
  ])("has no file of an import cancelled $when", async ({ from }) => {
    const { harness, store } = await openPool();
    await importStarDict(store, "kept", await picked(harness));
    const controller = new AbortController();
    const reason = new Error("cancelled");

    const ended = importStarDict(store, "a", await picked(harness, large(4)), {
      signal: controller.signal,
      onProgress(share) {
        if (share >= from) controller.abort(reason);
      },
    });

    await expect(ended).rejects.toBe(reason);
    await harness.close();
    expect(await filesOf(harness.pool)).toHaveLength(1);
    expectNothingUncaught(harness);
  });

  // The pool starts with six files, so it has to grow while the storage is full,
  // for the sixth dictionary and again for the seventh. With some bytes to spare,
  // a new file is made, but not the NAME_BYTES that it starts with.
  it.each([
    { when: "cannot be made", spare: 0 },
    { when: "is made but not written", spare: NAME_BYTES / 4 },
  ])(
    "grows once there is room again after its new file $when",
    async ({ spare }) => {
      const { harness, store } = await openPool();
      const files = await picked(harness);
      for (const id of ["1", "2", "3", "4", "5"]) {
        await importStarDict(store, id, files);
      }

      for (const id of ["6", "7"]) {
        const makeRoom = await harness.fillStorage(spare);
        const refused = importStarDict(store, id, files);
        await expect(refused).rejects.toMatchObject({ reason: "storage-full" });
        await makeRoom();

        await importStarDict(store, id, files);
      }

      expect(await store.find("7", "primary", "ab")).toHaveLength(1);
      expectNothingUncaught(harness);
    },
  );

  // The page goes away in the middle: SQLite still has everything in memory then,
  // or has already written a part, once that is more than its cache of 16 MiB.
  it.each([
    { when: "at the start", articles: 2, from: 0, written: 0 },
    { when: "near the end", articles: 24, from: 0.9, written: 1024 * 1024 },
  ])(
    "removes what an import left that was interrupted $when",
    async ({ articles, from, written }) => {
      const { harness, store } = await openPool();
      await importStarDict(store, "kept", await picked(harness));
      const files = await picked(harness, large(articles));
      await new Promise<void>((resolve) => {
        const ended = importStarDict(store, "a", files, {
          onProgress(share) {
            if (share >= from) resolve(harness.close());
          },
        });
        void ended.catch(() => {});
      });
      const left = await filesOf(harness.pool);
      expect(left).toHaveLength(2);
      const contents = await Promise.all(left.map((one) => one.getFile()));
      const largest = Math.max(...contents.map(({ size }) => size));
      expect(largest).toBeGreaterThan(written);

      const later = await harness.visit();
      const listed = await later.open();

      expect(listed).toMatchObject([{ id: "kept" }]);
      expect(await later.find("kept", "primary", "ab")).toHaveLength(1);
      await harness.close();
      expect(await filesOf(harness.pool)).toHaveLength(1);
      expectNothingUncaught(harness);
    },
  );

  // SQLite has written page 1 then, which holds the mark of a complete import, and
  // none of the pages that it says the file has.
  it("removes what an import left that was interrupted in the COMMIT", async () => {
    const { harness, store } = await openPool();
    await importStarDict(store, "kept", await picked(harness));
    const stuck = new BroadcastChannel("stuck-commit");
    onTestFinished(() => stuck.close());
    const script = new URL("./worker/testing/stuck-commit.ts", import.meta.url);
    const second = await harness.visit();
    await openWith(script, second);
    const isStuck = new Promise((resolve) => {
      stuck.addEventListener("message", resolve, { once: true });
    });
    const ended = importStarDict(second, "a", await picked(harness));
    await Promise.race([isStuck, ended]);
    await harness.close();
    expect(await filesOf(harness.pool)).toHaveLength(2);

    const later = await harness.visit();
    const listed = await later.open();

    expect(listed).toMatchObject([{ id: "kept" }]);
    expect(await later.find("kept", "primary", "ab")).toHaveLength(1);
    await harness.close();
    expect(await filesOf(harness.pool)).toHaveLength(1);
    expectNothingUncaught(harness);
  });

  /** A write of bytes that mean nothing, this far into a file of SQLite. */
  const overwrite = (at: number): WriteParams => ({
    type: "write",
    position: NAME_BYTES + at,
    data: new Uint8Array(64).fill(0xff),
  });

  // What is overwritten: the start of the file, with the mark of a complete
  // import in it, or only the list of tables after that. What is cut off:
  // everything after the first page, which has both.
  it.each<{ what: string; damage: WriteParams; message: string }>([
    {
      what: "its start",
      damage: overwrite(0),
      message: "file is not a database",
    },
    {
      what: "its tables",
      damage: overwrite(100),
      message: "disk image is malformed",
    },
    {
      what: "its end",
      damage: { type: "truncate", size: NAME_BYTES + 4096 },
      message: "disk image is malformed",
    },
  ])(
    "leaves a damaged dictionary where it is when $what cannot be read",
    async ({ damage, message }) => {
      const { harness, store } = await openPool();
      await importStarDict(store, "hurt", await picked(harness));
      await harness.close();
      const [hurt] = await filesOf(harness.pool);
      const second = await harness.visit();
      await second.open();
      await importStarDict(second, "kept", await picked(harness));
      await harness.close();
      const writable = await hurt!.createWritable({ keepExistingData: true });
      await writable.write(damage);
      await writable.close();

      const later = await harness.visit();
      const listed = await later.open();

      expect(listed).toMatchObject([{ id: "kept" }]);
      expect(await later.find("kept", "primary", "ab")).toHaveLength(1);
      await expect(later.find("hurt", "primary", "ab")).rejects.toThrow();
      expect(harness.uncaught).toMatchObject([
        { name: "SQLite3Error", message: expect.stringContaining(message) },
      ]);
      await harness.close();
      expect(await filesOf(harness.pool)).toHaveLength(2);
    },
  );
});
