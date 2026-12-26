// What every TranslationSource must do (QA-2). The same suite checks a real
// source and the fake the unit tests use.
import { describe, expect, it } from "vitest";
import type {
  Article,
  TranslationRequest,
  TranslationSource,
} from "./translation/translation-source.ts";

/** A source under test and the means to catch it in the middle of a lookup. */
export interface TranslationSourceHarness {
  readonly source: TranslationSource;
  /**
   * Holds up the answer of every later lookup, until the returned function lets
   * them all go and ends the holding.
   */
  holdLookups(): () => void;
}

/** What a source knows: the articles of each Headword. */
export type KnownArticles = ReadonlyMap<string, readonly Article[]>;

const BREAD: readonly Article[] = [
  {
    headword: "bread",
    contents: [
      { contentType: "t", body: "bred" },
      { contentType: "m", body: "a food baked from dough" },
    ],
  },
  {
    headword: "Bread",
    contents: [{ contentType: "h", body: "<i>slang</i> money" }],
  },
];

/** A request for the Word `text`. */
const word = (text: string): TranslationRequest => ({
  text,
  kind: "word",
  context: "The bread is still warm.",
});

/**
 * Runs the contract against one implementation. `create` is called once per test
 * and gives a source that knows exactly `known`.
 */
export function describeTranslationSourceContract(
  name: string,
  create: (known: KnownArticles) => Promise<TranslationSourceHarness>,
): void {
  /** A harness whose source knows the articles of this suite. */
  const start = () => create(new Map([["bread", BREAD]]));

  describe(`${name} as TranslationSource`, () => {
    it("gives the articles of a text it knows", async () => {
      const { source } = await start();

      const result = await source.lookUp(
        word("bread"),
        new AbortController().signal,
      );

      expect(result).toEqual({ kind: "found", articles: BREAD });
    });

    it("answers not-found for a text it does not know", async () => {
      const { source } = await start();

      const result = await source.lookUp(
        word("quinoa"),
        new AbortController().signal,
      );

      expect(result).toEqual({ kind: "not-found" });
    });

    it("does not look up with a signal that has already fired", async () => {
      const { source } = await start();
      const controller = new AbortController();
      const reason = { because: "another Word" };
      controller.abort(reason);

      const lookup = source.lookUp(word("bread"), controller.signal);

      await expect(lookup).rejects.toBe(reason);
    });

    it("gives up a lookup when the signal fires", async () => {
      const { source, holdLookups } = await start();
      const release = holdLookups();
      const controller = new AbortController();
      const reason = { because: "another Word" };

      const lookup = source.lookUp(word("bread"), controller.signal);
      controller.abort(reason);

      await expect(lookup).rejects.toBe(reason);
      release();
    });

    it("can be used again after a cancelled lookup", async () => {
      const { source, holdLookups } = await start();
      const release = holdLookups();
      const controller = new AbortController();
      const cancelled = source.lookUp(word("bread"), controller.signal);
      controller.abort({ because: "another Word" });
      await cancelled.catch(() => {});
      release();

      const result = await source.lookUp(
        word("bread"),
        new AbortController().signal,
      );

      expect(result).toEqual({ kind: "found", articles: BREAD });
    });

    it("answers each of two lookups at once for its own text", async () => {
      const { source, holdLookups } = await start();
      const release = holdLookups();
      const { signal } = new AbortController();

      const known = source.lookUp(word("bread"), signal);
      const unknown = source.lookUp(word("quinoa"), signal);
      release();

      await expect(known).resolves.toEqual({ kind: "found", articles: BREAD });
      await expect(unknown).resolves.toEqual({ kind: "not-found" });
    });
  });
}
