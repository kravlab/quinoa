// An import with a Hunspell pair by the real writer, in memory, for the tests of
// the form-generation step.
import {
  dictionaryFormat,
  type DictionaryFormat,
} from "../dictionaries/dictionary-formats.ts";
import { hunspellForms } from "../dictionaries/hunspell/hunspell-forms.ts";
import {
  importDictionary,
  type DictionaryImport,
} from "../dictionaries/import-dictionary.ts";
import { FakeDictionaryFile } from "./fake-dictionary-file.ts";
import { FakePickedFile } from "./fake-picked-file.ts";
import { fakeDecoderFor } from "./fake-text-decoding.ts";
import { importTools } from "./import-tools.ts";
import { binary } from "./stardict-files.ts";

/** A Headword, and after it the synonyms of the same article. */
export type Words = readonly [headword: string, ...synonyms: string[]];

/** What a test says of its import. */
export interface FormsSetup {
  readonly articles: readonly Words[];
  /** By default the flag S gives a word the form with "s" at its end. */
  readonly aff?: string;
  /** The lines of the .dic after the first one. */
  readonly entries: readonly string[];
  /** What the first line says; by default how many entries there are. */
  readonly count?: number;
  /** Tells when the storage is full; by default it never is. */
  readonly isFull?: () => boolean;
  /** What is special about the import. */
  readonly change?: Partial<DictionaryImport>;
}

/**
 * StarDict, but whatever is opened is a dictionary with one article for each of
 * these. It reads every file whole at the start.
 */
const formatOf = (articles: readonly Words[]): DictionaryFormat => ({
  ...dictionaryFormat("stardict"),
  open: (files, { onRead }) => {
    files.forEach(({ size }) => onRead(size));
    return Promise.resolve({
      name: "Test",
      metadata: {},
      async *articles() {
        yield articles.map(([headword, ...synonyms]) => ({
          headword,
          synonyms,
          contentType: "m",
          body: new Uint8Array(),
        }));
      },
    });
  },
});

/** Rules that give a word this many forms, "1" and up at its end, by the flag. */
export function numbering(flag: string, count: number): string {
  const rules = Array.from(
    { length: count },
    (_, index) => `SFX ${flag} 0 ${index + 1} .\n`,
  );
  return `SFX ${flag} Y ${count}\n${rules.join("")}`;
}

/** Starts to import a dictionary with a Hunspell pair in ISO 8859-1. */
export function startWithForms({
  articles,
  aff = "SFX S Y 1\nSFX S 0 s .\n",
  entries,
  count = entries.length,
  isFull,
  change,
}: FormsSetup) {
  const target = new FakeDictionaryFile(isFull);
  const pair = {
    aff: new FakePickedFile("en.aff", binary(aff)),
    dic: new FakePickedFile(
      "en.dic",
      binary([count, ...entries, ""].join("\n")),
    ),
  };
  const told: number[] = [];
  const ended = importDictionary({
    format: formatOf(articles),
    files: [],
    tools: importTools(),
    target,
    forms: hunspellForms(pair, fakeDecoderFor),
    onProgress: (share) => told.push(share),
    ...change,
  });
  /** The Headwords and kinds of what a key leads to. */
  const found = (key: string, by: "primary" | "secondary" = "primary") =>
    target.find(by, key).map(({ headword, kind }) => `${headword}: ${kind}`);
  return { target, pair, told, ended, found };
}
