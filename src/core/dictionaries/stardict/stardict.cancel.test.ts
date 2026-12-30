// How far an import of StarDict has come, and how it is cancelled (DICT-7,
// ARCH-23).
import { describe, expect, it, vi } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import { importTools } from "../../testing/import-tools.ts";
import {
  binary,
  PACKED_HELLO_WORLD,
  readStarDict,
  starDictFiles,
  synRecord,
} from "../../testing/stardict-files.ts";
import { stardict } from "./stardict.ts";

/** Two chunks of 1 MiB and one byte. */
const LONG = "-".repeat(2 * 1024 * 1024 + 1);

describe("the progress of stardict", () => {
  it("counts the bytes of every file, also those after the last article", async () => {
    const files = starDictFiles({ syn: synRecord("z", 0), dict: LONG });
    const counted: number[] = [];

    await readStarDict(
      files,
      importTools({ onRead: (bytes) => counted.push(bytes) }),
    );

    const [ifo, idx, dict, syn] = files.map(({ size }) => size);
    expect(counted).toEqual([ifo, idx, syn, 1048576, 1048576, 1]);
    expect(dict).toBe(2 * 1048576 + 1);
  });
});

describe("a cancelled import of stardict", () => {
  const reason = new Error("cancelled");

  it("reads nothing when it is cancelled before the start", async () => {
    const files = starDictFiles();
    const controller = new AbortController();
    controller.abort(reason);

    await expect(
      stardict.open(files, importTools({ signal: controller.signal })),
    ).rejects.toBe(reason);
    expect(files.map(({ reads }) => reads)).toEqual([0, 0, 0]);
  });

  // Also when the read that was under way fails after all.
  it.each([
    { name: "small.ifo", fails: false },
    { name: "small.idx", fails: false },
    { name: "small.syn", fails: false },
    { name: "small.dict", fails: false },
    { name: "small.dict", fails: true },
  ])(
    "rejects with the reason after the read of $name",
    async ({ name, fails }) => {
      const files = starDictFiles({ syn: synRecord("z", 0) });
      const file = files.find((one) => one.name === name)!;
      const release = file.holdReads();
      const controller = new AbortController();
      const reading = readStarDict(
        files,
        importTools({ signal: controller.signal }),
      );
      await vi.waitFor(() => expect(file.reads).toBe(1));

      if (fails) file.makeUnreadable();
      controller.abort(reason);
      release();

      await expect(reading).rejects.toBe(reason);
    },
  );

  it("gives no more articles after the batch at hand", async () => {
    const files = starDictFiles({ dict: LONG });
    const controller = new AbortController();
    const tools = importTools({ signal: controller.signal });
    const batches = (await stardict.open(files, tools))
      .articles()
      [Symbol.asyncIterator]();
    expect((await batches.next()).value).toHaveLength(1);

    controller.abort(reason);

    await expect(batches.next()).rejects.toBe(reason);
    expect(files[2]!.reads).toBe(1);
  });

  // One read brings in both blocks, and the article is in the first.
  it("stops within one packed chunk too", async () => {
    const [ifo, idx] = starDictFiles();
    const dict = new FakePickedFile(
      "small.dict.dz",
      binary(PACKED_HELLO_WORLD),
    );
    const controller = new AbortController();
    const tools = importTools({ signal: controller.signal });
    const batches = (await stardict.open([ifo!, idx!, dict], tools))
      .articles()
      [Symbol.asyncIterator]();
    expect((await batches.next()).value).toHaveLength(1);

    controller.abort(reason);

    await expect(batches.next()).rejects.toBe(reason);
  });
});
