// The affix tests of Hunspell itself (QA-26): each .aff and .dic with the words
// that they have to make, .good, and must not make, .wrong. A script downloads the
// files into an ignored cache.
import { describe, expect, it } from "vitest";
import { hunspellFiles } from "../../testing/hunspell-files.ts";

/** The files as data URLs, which need no server and no file system. */
const urls = import.meta.glob<string>(
  "../../../../node_modules/.cache/hunspell-tests/*",
  {
    query: "?url&inline",
    import: "default",
    eager: true,
    // Without it no file in node_modules is found.
    exhaustive: true,
  },
);

const files = new Map(
  Object.entries(urls).map(([path, url]) => [
    path.slice(path.lastIndexOf("/") + 1),
    url,
  ]),
);

/** The tests to run, by the base name of their files. */
const tests = [
  "affixes",
  "alias",
  "alias2",
  "alias3",
  "base",
  "base_utf",
  "circumfix",
  "complexprefixes",
  "complexprefixes2",
  "complexprefixesutf",
  "condition",
  "condition_utf",
  "conditionalprefix",
  "encoding",
  "flag",
  "flaglong",
  "flagnum",
  "flagutf8",
  "fullstrip",
  "gh106",
  "gh1060",
  "gh1076",
  "needaffix3",
  "needaffix5",
  "oconv",
  "pfxdot",
  "trace_avoidflag",
  "trace_circumfix",
  "trace_xprod",
  "utf8",
  "utf8_bom",
  "zeroaffix",
];

/**
 * How many words of a .good the affix rules do not make, by the base name; every
 * other test has none. Each of them is explained by `isExplained`. The words
 * themselves are not kept here: they are not data of this project (QA-20).
 */
const notMade: Readonly<Record<string, number>> = {
  base: 13,
  base_utf: 17,
  encoding: 2,
  gh106: 2,
  utf8_bom: 1,
  zeroaffix: 2,
};

/**
 * A word without its letter case and the full stops at its end. The lower case of
 * the capital I with a dot is "i" and U+0307, so the latter goes too.
 */
const folded = (word: string) =>
  word.toLowerCase().replaceAll("\u0307", "").replace(/\.+$/, "");

/**
 * Tells why a word of a .good may be missing among the valid words:
 * - it equals one of them but for letter case and full stops at its end, which
 *   Hunspell takes as well when it checks spelling; the lookup of Quinoa has
 *   rules of its own for that;
 * - it is the word of an entry that is none by itself and that an affix of
 *   nothing makes valid: a word is never given as a form of itself.
 */
function isExplained(
  valid: ReadonlySet<string>,
  entryWords: ReadonlySet<string>,
): (word: string) => boolean {
  const validFolded = new Set([...valid].map(folded));
  return (word) => validFolded.has(folded(word)) || entryWords.has(word);
}

const { open, entriesOf, formsIn } = hunspellFiles({
  encode: (text) => new TextEncoder().encode(text),
  decoder: (label) => new TextDecoder(label),
});

/** The content of a file, or nothing when the test has no such file. */
async function load(name: string): Promise<Uint8Array> {
  const url = files.get(name);
  if (url === undefined) return new Uint8Array();
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

/** The words of a .good or a .wrong, one in a line; both are UTF-8. */
const wordsOf = async (name: string) =>
  new TextDecoder()
    .decode(await load(name))
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

/**
 * Every word that is valid by the .dic and the rules, and the word of every
 * entry, valid or not.
 */
async function wordsByRules(name: string) {
  const aff = await load(`${name}.aff`);
  const affixes = open(aff);
  const valid = new Set<string>();
  const entryWords = new Set<string>();
  // An entry with this flag has forms, but is no word itself. Nothing in the
  // reader depends on it, so it is read here.
  const needsAffix = /^(?:NEEDAFFIX|PSEUDOROOT)\s+(\S+)/m.exec(
    new TextDecoder().decode(aff),
  )?.[1];
  for (const entry of await entriesOf(aff, await load(`${name}.dic`))) {
    entryWords.add(entry.word);
    if (!needsAffix || !entry.flags.includes(needsAffix)) valid.add(entry.word);
    for (const form of formsIn(affixes, entry)) valid.add(form);
  }
  return { valid, entryWords };
}

describe("the affix tests of Hunspell", () => {
  it("are downloaded: run pnpm run gate:hunspell-tests", () => {
    const missing = tests.filter(
      (name) => !files.has(`${name}.aff`) || !files.has(`${name}.good`),
    );

    expect(missing, "run pnpm run gate:hunspell-tests").toEqual([]);
  });

  describe.runIf(files.size > 0)("have the right words", () => {
    it.each(tests)("in %s", async (name) => {
      const { valid, entryWords } = await wordsByRules(name);

      const good = await wordsOf(`${name}.good`);
      const wrong = await wordsOf(`${name}.wrong`);
      expect(good).not.toEqual([]);
      const missing = good.filter((word) => !valid.has(word));
      expect(missing).toHaveLength(notMade[name] ?? 0);
      const explained = isExplained(valid, entryWords);
      expect(missing.filter((word) => !explained(word))).toEqual([]);
      expect(wrong.filter((word) => valid.has(word))).toEqual([]);
    });
  });
});
