// Which picked files make up a StarDict dictionary (DICT-26).
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../../testing/fake-picked-file.ts";
import { stardict } from "./stardict.ts";

/** What is recognized among files of these names, each file as its name. */
function recognized(...names: string[]) {
  const files = names.map((name) => new FakePickedFile(name));
  const { dictionaries, others } = stardict.recognize(files);
  return {
    dictionaries: dictionaries.map(({ name, files, complete }) => ({
      name,
      files: files.map((file) => file.name),
      complete,
    })),
    others: others.map((file) => file.name),
  };
}

describe("stardict.recognize()", () => {
  it("takes the files with the base name of an .ifo as one dictionary", () => {
    expect(recognized("a.dict", "a.idx", "a.ifo", "a.syn")).toEqual({
      dictionaries: [
        {
          name: "a",
          files: ["a.ifo", "a.idx", "a.dict", "a.syn"],
          complete: true,
        },
      ],
      others: [],
    });
  });

  it.each([
    ["a.ifo", "a.idx.gz", "a.dict.dz", "a.syn.gz"],
    ["a.ifo", "a.idx.dz", "a.dict", "a.syn.dz"],
    ["En.Ru.IFO", "en.ru.idx", "EN.RU.Dict.Dz", "en.ru.SYN.GZ"],
  ])("takes %s with %s, %s and %s", (...names) => {
    const { dictionaries, others } = recognized(...names);

    expect(dictionaries.map(({ files }) => files)).toEqual([names]);
    expect(others).toEqual([]);
  });

  it("leaves other files out, the Hunspell ones among them", () => {
    const { dictionaries, others } = recognized(
      ...["b.mp4", "a.ifo", "a.idx", "a.dict", "a.dict.gz", "a.aff", "a.dic"],
      ...["res.rifo", "ifo"],
    );

    expect(dictionaries.map(({ files }) => files)).toEqual([
      ["a.ifo", "a.idx", "a.dict"],
    ]);
    expect(others).toEqual(
      ["b.mp4", "a.dict.gz", "a.aff", "a.dic"].concat("res.rifo", "ifo"),
    );
  });

  it.each([
    { missing: ".idx", names: ["a.ifo", "a.dict", "a.syn"] },
    { missing: ".dict", names: ["a.ifo", "a.idx", "a.syn"] },
    { missing: ".ifo", names: ["a.idx", "a.dict", "a.syn"] },
  ])("finds a set without its $missing incomplete", ({ names }) => {
    expect(recognized(...names)).toEqual({
      dictionaries: [{ name: "a", files: names, complete: false }],
      others: [],
    });
  });

  it("orders the dictionaries by the first file of each in the pick", () => {
    const { dictionaries } = recognized(
      ...["x.mp4", "c.dict", "b.syn", "a.ifo", "C.idx", "b.ifo"],
    );

    expect(dictionaries).toEqual([
      { name: "c", files: ["C.idx", "c.dict"], complete: false },
      { name: "b", files: ["b.ifo", "b.syn"], complete: false },
      { name: "a", files: ["a.ifo"], complete: false },
    ]);
  });

  it.each([
    {
      which: "the one equal in case",
      names: ["en.ifo", "EN.idx", "en.idx", "en.dict"],
      files: ["en.ifo", "en.idx", "en.dict"],
      others: ["EN.idx"],
    },
    {
      which: "otherwise the first by code points",
      names: ["en.ifo", "eN.idx", "En.idx", "en.dict"],
      files: ["en.ifo", "En.idx", "en.dict"],
      others: ["eN.idx"],
    },
    {
      which: "the unpacked one of several extensions, whatever its case",
      names: ["en.ifo", "en.idx.gz", "EN.idx", "en.dict.dz", "en.dict"],
      files: ["en.ifo", "EN.idx", "en.dict"],
      others: ["en.idx.gz", "en.dict.dz"],
    },
  ])("takes $which of files of one kind", ({ names, files, others }) => {
    expect(recognized(...names)).toEqual({
      dictionaries: [{ name: "en", files, complete: true }],
      others,
    });
  });

  it("makes a dictionary of every .ifo, which may share the other files", () => {
    expect(recognized("a.idx", "A.ifo", "a.ifo", "a.dict", "A.dict")).toEqual({
      dictionaries: [
        { name: "A", files: ["A.ifo", "a.idx", "A.dict"], complete: true },
        { name: "a", files: ["a.ifo", "a.idx", "a.dict"], complete: true },
      ],
      others: [],
    });
  });

  it("sees no dictionary in no files", () => {
    expect(recognized()).toEqual({ dictionaries: [], others: [] });
  });
});
