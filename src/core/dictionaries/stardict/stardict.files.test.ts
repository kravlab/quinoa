// What becomes of the files of a StarDict set themselves: missing, no longer
// readable, packed (DICT-5, DICT-8, DICT-26).
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import { importTools } from "../../testing/import-tools.ts";
import {
  binary,
  idxRecord,
  PACKED_HELLO_WORLD,
  readStarDict,
  starDictFiles,
  synRecord,
} from "../../testing/stardict-files.ts";
import { DamagedGzip } from "../gzip.ts";
import { stardict } from "./stardict.ts";

describe("the files in stardict.open()", () => {
  it.each(["small.ifo", "small.idx", "small.dict"])(
    "refuses a set without %s, whoever recognized it",
    async (missing) => {
      const files = starDictFiles().filter(({ name }) => name !== missing);

      await expect(stardict.open(files, importTools())).rejects.toMatchObject({
        name: "ImportFailure",
        reason: "incomplete",
      });
    },
  );

  it.each(["small.ifo", "small.idx", "small.dict", "small.syn"])(
    "tells that %s can no longer be read, with the cause",
    async (gone) => {
      const files = starDictFiles({ syn: synRecord("z", 0) });
      const cause = new Error("The file is gone.");
      files.find(({ name }) => name === gone)!.makeUnreadable(cause);

      await expect(readStarDict(files)).rejects.toMatchObject({
        name: "ImportFailure",
        reason: "unreadable",
        cause,
      });
    },
  );

  it("finds a file damaged that has fewer bytes than its size", async () => {
    const [ifo, idx, dict] = starDictFiles({ dict: "xy" });
    const shorter = {
      name: "small.dict",
      size: 3,
      read: (offset: number, length: number) => dict!.read(offset, length),
    };

    await expect(readStarDict([ifo!, idx!, shorter])).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "damaged",
    });
  });

  /** A dictionary whose .dict is packed, with this content. */
  function packedFiles(content: string, name = "small.dict.dz") {
    const [ifo, idx] = starDictFiles({ idx: idxRecord("ab", 6, 5) });
    return [ifo!, idx!, new FakePickedFile(name, binary(content))] as const;
  }

  it.each(["small.dict.dz", "SMALL.DICT.DZ"])("unpacks %s", async (name) => {
    const files = packedFiles(PACKED_HELLO_WORLD, name);

    expect(await readStarDict(files)).toMatchObject([
      { headword: "ab", body: "world" },
    ]);
  });

  it("finds a file damaged that does not unpack, with the cause", async () => {
    const files = packedFiles(PACKED_HELLO_WORLD.slice(0, -1));

    await expect(readStarDict(files)).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "damaged",
      cause: new DamagedGzip(),
    });
  });

  it("tells a packed file that is gone from a damaged one", async () => {
    const files = packedFiles(PACKED_HELLO_WORLD);
    files[2].makeUnreadable();

    await expect(readStarDict(files)).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "unreadable",
    });
  });

  // As FileAccess gives a file that was gone at the pick already.
  it("tells the same of a file without a size", async () => {
    const [ifo, idx] = starDictFiles();
    const dict = new FakePickedFile("small.dict");
    dict.makeUnreadable();

    await expect(readStarDict([ifo!, idx!, dict])).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "unreadable",
    });
  });
});
