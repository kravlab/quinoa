// The articles of a StarDict dictionary: which bytes of the .dict each has and
// which words lead to it (DICT-5).
import { describe, expect, it } from "vitest";
import { importTools } from "../../testing/import-tools.ts";
import {
  idxRecord,
  readStarDict,
  starDictFiles,
} from "../../testing/stardict-files.ts";
import { stardict } from "./stardict.ts";

describe("the articles of stardict", () => {
  it("are the ranges that the .idx gives", async () => {
    const files = starDictFiles({
      ifo: { wordcount: "2" },
      idx: idxRecord("ab", 0, 3) + idxRecord("cd", 3, 2),
      dict: "xyzpq",
    });

    expect(await readStarDict(files)).toEqual([
      { headword: "ab", synonyms: [], contentType: "m", body: "xyz" },
      { headword: "cd", synonyms: [], contentType: "m", body: "pq" },
    ]);
  });

  it("may share a range, overlap, leave gaps and be empty", async () => {
    const files = starDictFiles({
      ifo: { wordcount: "6" },
      idx:
        idxRecord("tail", 6, 0) +
        idxRecord("whole", 1, 4) +
        idxRecord("same", 1, 4) +
        idxRecord("inner", 2, 1) +
        idxRecord("over", 3, 3) +
        idxRecord("head", 0, 0),
      dict: "-abcde",
    });

    const articles = await readStarDict(files);

    expect(articles.map(({ headword, body }) => [headword, body])).toEqual([
      ["head", ""],
      ["whole", "abcd"],
      ["same", "abcd"],
      ["inner", "b"],
      ["over", "cde"],
      ["tail", ""],
    ]);
  });

  it("are damaged when one goes beyond the .dict", async () => {
    const files = starDictFiles({ idx: idxRecord("ab", 1, 3), dict: "xyz" });

    await expect(readStarDict(files)).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "damaged",
    });
  });

  it("are none in a dictionary without entries", async () => {
    const files = starDictFiles({ ifo: { wordcount: "0" }, idx: "" });

    expect(await readStarDict(files)).toEqual([]);
  });

  it("come in batches while the .dict is read, in the order of their ranges", async () => {
    // Three chunks, each of 1 MiB but the last.
    const mebibyte = 1024 * 1024;
    const files = starDictFiles({
      ifo: { wordcount: "4" },
      idx:
        idxRecord("last", 2 * mebibyte, 2) +
        idxRecord("across", mebibyte - 1, mebibyte + 2) +
        idxRecord("inside", mebibyte, 1) +
        idxRecord("first", 0, 1),
      dict: `a${"-".repeat(mebibyte - 2)}bc${"-".repeat(mebibyte - 1)}de`,
    });
    const dict = files.find(({ name }) => name === "small.dict")!;
    const { articles } = await stardict.open(files, importTools());

    const batches = [];
    for await (const batch of articles()) {
      batches.push({
        reads: dict.reads,
        articles: batch.map(({ headword, body }) => ({
          headword,
          size: body.length,
          ends: String.fromCharCode(body[0]!, body.at(-1)!),
        })),
      });
    }

    expect(batches).toEqual([
      { reads: 1, articles: [{ headword: "first", size: 1, ends: "aa" }] },
      {
        reads: 3,
        articles: [
          { headword: "across", size: mebibyte + 2, ends: "bd" },
          { headword: "inside", size: 1, ends: "cc" },
          { headword: "last", size: 2, ends: "de" },
        ],
      },
    ]);
  });
});
