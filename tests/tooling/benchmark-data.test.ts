// The files that the generator of the benchmark data (QA-19) writes. The
// expected values are written by hand from the formats of StarDict, Hunspell
// and SRT.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { inflections } from "../../scripts/benchmark/hunspell.ts";
import {
  benchmarkFiles,
  parseArguments,
} from "../../scripts/benchmark-data.ts";
import {
  articles,
  data,
  formsOfPair,
  small,
  text,
  words,
} from "./benchmark-read.ts";

describe("the benchmark data generator", () => {
  it("makes a packed StarDict dictionary of the asked number of entries", () => {
    expect(data.manifest.dictionaryFiles).toContain("benchmark.dict.dz");
    expect(text("benchmark.ifo")).toContain("\nwordcount=500\n");
    expect(text("benchmark.ifo")).toContain("\nsametypesequence=h\n");
  });

  it("names unique Headwords of syllables, in the order of .idx", () => {
    const headwords = words("benchmark.idx.gz", 8);

    expect(headwords).toHaveLength(500);
    expect(new Set(headwords).size).toBe(500);
    expect(headwords).toEqual(headwords.toSorted());
    for (const headword of headwords) {
      expect(headword).toMatch(/^([bdfgklmnprstvz]?[aeiou][hlmnrstxy]?){2,4}$/);
    }
  });

  it("gives the very same bytes for the same parameters", () => {
    expect(benchmarkFiles(small).files).toEqual(data.files);
  });

  it("writes HTML articles of 100 to 600 bytes, of many lengths", () => {
    const sizes = articles().map((article) => {
      expect(article).toMatch(/^<p>.*<\/p>$/);
      return Buffer.byteLength(article);
    });

    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(100);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(600);
    expect(new Set(sizes).size).toBeGreaterThan(100);
  });

  it("gives some entries one synonym that no other word repeats", () => {
    const synonyms = words("benchmark.syn.dz", 4);
    const headwords = new Set(words("benchmark.idx.gz", 8));

    // One entry in ten.
    expect(synonyms).toHaveLength(50);
    expect(new Set(synonyms).size).toBe(50);
    expect(synonyms.filter((synonym) => headwords.has(synonym))).toEqual([]);
    expect(text("benchmark.ifo")).toContain("\nsynwordcount=50\n");
  });

  it("lists the same Headwords in the .dic, after their number", () => {
    const [count, ...lines] = text("benchmark.dic").trimEnd().split("\n");

    expect(data.manifest.hunspell).toEqual({
      aff: "benchmark.aff",
      dic: "benchmark.dic",
    });
    expect(count).toBe("500");
    expect(lines.map((line) => line.split("/")[0])).toEqual(
      words("benchmark.idx.gz", 8),
    );
    expect(text("benchmark.aff")).toMatch(/^SET UTF-8$/m);
  });

  it.each([
    ["bazy", "SDGRY", ["bazies", "bazied", "bazying", "bazier", "bazily"]],
    ["koy", "SDGRY", ["koys", "koyed", "koying", "koyer", "koyly"]],
    ["mose", "SDGRY", ["moses", "mosed", "mosing", "moser", "mosely"]],
    ["lan", "SDGRY", ["lans", "laned", "laning", "laner", "lanly"]],
    ["tas", "S", ["tases"]],
    ["tax", "S", ["taxes"]],
    ["tah", "S", ["tahes"]],
    ["lan", "SU", ["lans", "unlan", "unlans"]],
    ["lan", "DA", ["laned", "relan", "relaned"]],
    ["lan", "", []],
  ])(
    "makes of %s with the flags %j the forms of the rules",
    (word, flags, forms) => {
      expect(inflections(word, flags).toSorted()).toEqual(forms.toSorted());
    },
  );

  it("samples 200 Headwords spread over the dictionary, or all it has", () => {
    const all = words("benchmark.idx.gz", 8);
    const { headwords } = data.manifest.samples;

    expect(headwords).toHaveLength(200);
    // Every second or third of 500.
    expect(headwords.slice(0, 5)).toEqual([0, 2, 5, 7, 10].map((i) => all[i]));
    expect(headwords.at(-1)).toBe(all[497]);
    expect(data.manifest.parameters).toEqual({ entries: 500, cues: 120 });
    expect(data.manifest.bookname).toBe("Quinoa benchmark");
    expect(
      benchmarkFiles({ entries: 30, cues: 1 }).manifest.samples.headwords,
    ).toHaveLength(30);
  });

  it("samples 200 forms that only the Hunspell pair can find", () => {
    const made = formsOfPair();
    const written = new Set([
      ...words("benchmark.idx.gz", 8),
      ...words("benchmark.syn.dz", 4),
    ]);
    const { forms } = data.manifest.samples;

    expect(new Set(forms).size).toBe(200);
    expect(forms.filter((form) => !made.has(form))).toEqual([]);
    expect(forms.filter((form) => written.has(form))).toEqual([]);
    // Spread over the dictionary, whose entries are in the order of bytes.
    const bases = forms.map((form) => made.get(form)![0]!);
    const all = words("benchmark.idx.gz", 8);
    expect(all.indexOf(bases[0]!)).toBeLessThan(10);
    expect(all.indexOf(bases.at(-1)!)).toBeGreaterThan(490);
  });

  it("gives an entry 2 to 4 forms on average", () => {
    const perEntry = formsOfPair().size / 500;

    expect(perEntry).toBeGreaterThanOrEqual(2);
    expect(perEntry).toBeLessThanOrEqual(4);
  });

  it("samples 200 words that the dictionary cannot find at all", () => {
    const known = new Set([
      ...words("benchmark.idx.gz", 8),
      ...words("benchmark.syn.dz", 4),
      ...formsOfPair().keys(),
    ]);
    const { missing } = data.manifest.samples;

    expect(new Set(missing).size).toBe(200);
    expect(missing.filter((word) => known.has(word))).toEqual([]);
  });

  it("writes an SRT of the asked number of Cues, one after another", () => {
    expect(data.manifest.srt).toBe("benchmark.srt");
    const blocks = text("benchmark.srt").trimEnd().split("\r\n\r\n");
    const known = new Set([
      ...words("benchmark.idx.gz", 8),
      ...formsOfPair().keys(),
    ]);
    const time = "(\\d\\d):([0-5]\\d):([0-5]\\d),(\\d{3})";
    const times = new RegExp(`^${time} --> ${time}$`);
    let ended = 0;
    let italic = 0;

    expect(blocks).toHaveLength(120);
    blocks.forEach((block, index) => {
      const [number, range = "", ...lines] = block.split("\r\n");
      const [h, m, s, ms, h2, m2, s2, ms2] = times
        .exec(range)!
        .slice(1)
        .map(Number);
      const start = ((h! * 60 + m!) * 60 + s!) * 1000 + ms!;
      const end = ((h2! * 60 + m2!) * 60 + s2!) * 1000 + ms2!;
      expect(number).toBe(String(index + 1));
      expect(start).toBeGreaterThanOrEqual(ended);
      expect(end).toBeGreaterThan(start);
      ended = end;
      expect(lines.length).toBeOneOf([1, 2]);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(80);
        if (/^<i>.*<\/i>$/.test(line)) italic += 1;
        const said = line.replace(/<\/?i>/g, "").toLowerCase();
        expect(said).toMatch(/^[a-z]+([,]? [a-z]+)*[.?!]$/);
        for (const word of said.match(/[a-z]+/g)!) {
          expect(known).toContain(word);
        }
      }
    });
    expect(italic).toBeGreaterThan(0);
    expect(italic).toBeLessThan(40);
  });

  it("counts the hours of a film of many Cues beyond one day", () => {
    const { files } = benchmarkFiles({ entries: 30, cues: 40_000 });
    const last = text("benchmark.srt", files)
      .trimEnd()
      .split("\r\n\r\n")
      .at(-1)!;

    // 40,000 Cues of at least 1.1 s each take more than 12 hours; 24 is no end.
    expect(last).toMatch(/\n(2[4-9]|[3-9]\d):\d\d:\d\d,\d{3} --> /);
  });

  it("reads the arguments of a run", () => {
    expect(
      parseArguments(["--out", "data", "--entries", "1000", "--cues", "20"]),
    ).toEqual({ out: "data", entries: 1000, cues: 20 });
  });

  it.each([
    [["--entries", "10", "--cues", "10"], "--out is missing"],
    [["--out", "d", "--cues", "10"], "--entries is missing"],
    [["--out", "d", "--entries", "10"], "--cues is missing"],
    [["--out", "d", "--entries", "1.5", "--cues", "1"], "--entries must be"],
    [["--out", "d", "--entries", "0", "--cues", "1"], "--entries must be"],
    [["--out", "d", "--entries", "1", "--cues=-2"], "--cues must be"],
    [["--out", "d", "--entries", "1", "--cues", "ten"], "--cues must be"],
    [["--out", "d", "--entries", "1", "--cues", ""], "--cues must be"],
    [
      ["--out", "d", "--entries", "200001", "--cues", "1"],
      "--entries must be at most 200000",
    ],
  ])("refuses the arguments %j", (argv, message) => {
    expect(() => parseArguments(argv)).toThrow(message);
  });

  it("writes the files and the manifest when run", () => {
    const directory = mkdtempSync(join(tmpdir(), "benchmark-data-"));
    const out = join(directory, "not-yet-there");
    const script = fileURLToPath(
      new URL("../../scripts/benchmark-data.ts", import.meta.url),
    );
    try {
      execFileSync(process.execPath, [
        script,
        ...["--out", out, "--entries", "500", "--cues", "120"],
      ]);

      expect(readdirSync(out).toSorted()).toEqual(
        [
          "benchmark.aff",
          "benchmark.dic",
          "benchmark.dict.dz",
          "benchmark.idx.gz",
          "benchmark.ifo",
          "benchmark.srt",
          "benchmark.syn.dz",
          "manifest.json",
        ].toSorted(),
      );
      expect(
        JSON.parse(readFileSync(join(out, "manifest.json"), "utf8")),
      ).toEqual(data.manifest);
      for (const [name, bytes] of data.files) {
        expect(readFileSync(join(out, name)).equals(bytes)).toBe(true);
      }
    } finally {
      rmSync(directory, { recursive: true });
    }
  });
});
