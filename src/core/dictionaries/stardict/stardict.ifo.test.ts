// What a StarDict dictionary says of itself in its .ifo (DICT-5, DICT-27).
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import { importTools } from "../../testing/import-tools.ts";
import { binary, starDictFiles } from "../../testing/stardict-files.ts";
import { stardict } from "./stardict.ts";

/** Opens the small dictionary with these lines in its .ifo. */
const openWith = (ifo: Record<string, string | null>) =>
  stardict.open(starDictFiles({ ifo }), importTools());

describe("the .ifo in stardict.open()", () => {
  it("names the dictionary and gives its lines as metadata", async () => {
    const { name, metadata } = await openWith({ author: "a=b" });

    expect(name).toBe("Small");
    expect(metadata).toEqual({
      version: "2.4.2",
      bookname: "Small",
      wordcount: "1",
      idxfilesize: "11",
      sametypesequence: "m",
      author: "a=b",
    });
  });

  // UTF-8: the mark, and "\u00e9" in the name.
  it("reads past a byte order mark, CRLF, spaces and lines of no use", async () => {
    const [, ...others] = starDictFiles();
    const text =
      "\xef\xbb\xbfversion = 3.0.0 \r\n" +
      "StarDict's dict ifo file\r\n\r\n" +
      "bookname=Caf\xc3\xa9 \r\nwordcount=1\r\nidxfilesize=11\r\n" +
      "sametypesequence=m";
    const ifo = new FakePickedFile("small.ifo", binary(text));

    const { name, metadata } = await stardict.open(
      [ifo, ...others],
      importTools(),
    );

    expect(name).toBe("Caf\u00e9");
    expect(metadata).toEqual({
      version: "3.0.0",
      bookname: "Caf\u00e9",
      wordcount: "1",
      idxfilesize: "11",
      sametypesequence: "m",
    });
  });

  // Nothing else is right in it, and still the version is what is told.
  it.each(["2.4.1", "3.0", "2.4.2a", "", null])(
    "refuses the version %s before anything else (DICT-27)",
    async (version) => {
      const ifo = { version, bookname: null, idxfilesize: "x" };

      await expect(openWith(ifo)).rejects.toMatchObject({
        name: "ImportFailure",
        reason: "unsupported-version",
      });
    },
  );

  it("tells the bookname also when it finds another line damaged (ERR-16)", async () => {
    const names: string[] = [];
    const tools = importTools({ onName: (name) => names.push(name) });

    await expect(
      stardict.open(starDictFiles({ ifo: { wordcount: "x" } }), tools),
    ).rejects.toMatchObject({ reason: "damaged" });
    expect(names).toEqual(["Small"]);
  });

  it("tells no name for another version, whose lines mean nothing known", async () => {
    const names: string[] = [];
    const tools = importTools({ onName: (name) => names.push(name) });

    await expect(
      stardict.open(starDictFiles({ ifo: { version: "2.4.3" } }), tools),
    ).rejects.toMatchObject({ reason: "unsupported-version" });
    expect(names).toEqual([]);
  });

  it.each<Record<string, string | null>>([
    { bookname: null },
    { bookname: " " },
    { wordcount: null },
    { wordcount: "" },
    { wordcount: "1.0" },
    { wordcount: "-1" },
    { idxfilesize: null },
    { idxfilesize: "0xb" },
    { sametypesequence: "m1" },
  ])("finds the lines %o damaged", async (ifo) => {
    await expect(openWith(ifo)).rejects.toMatchObject({
      name: "ImportFailure",
      reason: "damaged",
    });
  });
});
