// What the contract of DictionaryStore cannot see of the shared writer (DICT-4):
// what it writes besides the articles, and what becomes of the file it writes to.
import { describe, expect, it } from "vitest";
import { FakeDictionaryFile } from "../testing/fake-dictionary-file.ts";
import { FakePickedFile } from "../testing/fake-picked-file.ts";
import { importTools } from "../testing/import-tools.ts";
import type { DictionaryFormat } from "./dictionary-formats.ts";
import { ImportFailure, type ImportedArticle } from "./dictionary-importer.ts";
import {
  importDictionary,
  type DictionaryImport,
} from "./import-dictionary.ts";

/** An article "run", of which only the Headword matters. */
const RUN: ImportedArticle = {
  headword: "Run",
  synonyms: [],
  contentType: "m",
  body: new Uint8Array(),
};

/**
 * A format whose dictionaries have the article "run". It reads every file whole,
 * the last one with the article.
 */
const FORMAT: DictionaryFormat = {
  format: "test",
  metadataPrefix: "info",
  identityKeys: [],
  readContents: () => [],
  recognize: () => ({ dictionaries: [], others: [] }),
  open: (files, { onRead }) => {
    files.slice(0, -1).forEach(({ size }) => onRead(size));
    return Promise.resolve({
      name: "Test",
      metadata: { version: "7", name: "test" },
      async *articles() {
        onRead(files.at(-1)!.size);
        yield [RUN];
      },
    });
  },
};

/** Files of these sizes. */
const filesOf = (...sizes: number[]) =>
  sizes.map((size) => new FakePickedFile("test", new Uint8Array(size)));

/**
 * Imports the dictionary of the format above, with `change` as what is special
 * about it. Gives the file it was written to, the progress and the end.
 */
function start(change: Partial<DictionaryImport> = {}) {
  const target = new FakeDictionaryFile();
  const told: number[] = [];
  const ended = importDictionary({
    format: FORMAT,
    files: filesOf(1),
    tools: importTools(),
    target,
    onProgress: (share) => told.push(share),
    ...change,
  });
  return { target, told, ended };
}

describe("importDictionary", () => {
  it("tells which share of all files was read, and 1 only at the end", async () => {
    const { told, ended } = start({ files: filesOf(1, 2, 5) });

    await ended;

    expect(told).toEqual([0.125, 0.375, 1]);
  });

  it("tells only the 1 for files without content", async () => {
    const { told, ended } = start({ files: filesOf(0, 0) });

    await ended;

    expect(told).toEqual([1]);
  });

  it("writes what is known of the dictionary", async () => {
    const { target, ended } = start();

    await ended;

    expect(Object.fromEntries(target.meta)).toEqual({
      name: "Test",
      format: "test",
      "key-normalizer-version": "1",
      "info.version": "7",
      "info.name": "test",
    });
  });

  it("commits the file at the end", async () => {
    const { target, ended } = start();

    await ended;

    expect(target.state).toBe("committed");
    expect(target.find("primary", "run")).toHaveLength(1);
  });

  it("discards the file and rejects with the error that ended the import", async () => {
    const error = new Error("A bug.");
    const { target, ended } = start({
      onProgress() {
        throw error;
      },
    });

    await expect(ended).rejects.toBe(error);
    expect(target.state).toBe("discarded");
  });

  it("names the dictionary on a failure that comes after its name is read (ERR-16)", async () => {
    const failure = new ImportFailure("damaged", "A test one.");
    const { ended } = start({
      format: {
        ...FORMAT,
        open: (_, { onName }) => {
          onName("Test");
          return Promise.reject(failure);
        },
      },
    });

    await expect(ended).rejects.toBe(failure);
    expect(failure).toMatchObject({ dictionaryName: "Test" });
  });

  it("leaves a failure without a name when none was read by then", async () => {
    const failure = new ImportFailure("unreadable", "A test one.");
    const { ended } = start({
      format: { ...FORMAT, open: () => Promise.reject(failure) },
    });

    await expect(ended).rejects.toBe(failure);
    expect(failure.dictionaryName).toBeUndefined();
  });

  it("lets the form step add to the articles before the commit", async () => {
    const { target, told, ended } = start({
      forms: {
        files: [],
        async add(file) {
          expect(target.find("primary", "run")).toHaveLength(1);
          expect(told).not.toContain(1);
          await Promise.resolve();
          const keys = { primary: "ran", secondary: "ran" };
          file.addTerm({ article: 0, kind: "form", keys });
        },
      },
    });

    await ended;

    expect(target.find("primary", "ran")).toMatchObject([
      { headword: "Run", kind: "form" },
    ]);
  });

  it("goes on with nothing when it is cancelled after the last article", async () => {
    const controller = new AbortController();
    const reason = new Error("cancelled");
    let formSteps = 0;
    const { target, told, ended } = start({
      format: {
        ...FORMAT,
        open: () =>
          Promise.resolve({
            name: "Test",
            metadata: {},
            async *articles() {
              yield [RUN];
              controller.abort(reason);
            },
          }),
      },
      tools: importTools({ signal: controller.signal }),
      forms: {
        files: [],
        async add() {
          formSteps += 1;
        },
      },
    });

    await expect(ended).rejects.toBe(reason);
    expect(target.state).toBe("discarded");
    expect({ formSteps, told }).toEqual({ formSteps: 0, told: [] });
  });
});
