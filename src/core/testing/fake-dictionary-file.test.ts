import { expect, it } from "vitest";
import { FakeDictionaryFile } from "./fake-dictionary-file.ts";

// The rest is covered by the DictionaryStore contract, which imports into this file.

/** Adds an article whose content does not matter, and gives its id. */
const addArticle = (file: FakeDictionaryFile) =>
  file.addArticle({
    headword: "run",
    contentType: "m",
    body: new Uint8Array(),
  });

/** Gives the article a Headword with the primary key "run". */
const addHeadword = (file: FakeDictionaryFile, article: number) =>
  file.addTerm({
    article,
    kind: "headword",
    keys: { primary: "run", secondary: "run" },
  });

it("gives the articles of a Headword in the order in which they were added", () => {
  const file = new FakeDictionaryFile();
  const first = addArticle(file);
  const second = addArticle(file);

  addHeadword(file, second);
  addHeadword(file, first);

  expect(file.articlesOf("run")).toEqual([first, second]);
});

it("gives an article with two Headwords of one key once", () => {
  const file = new FakeDictionaryFile();
  const article = addArticle(file);

  addHeadword(file, article);
  addHeadword(file, article);

  expect(file.articlesOf("run")).toEqual([article]);
});
