import { describe, expect, it } from "vitest";
import { describeTranslationSourceContract } from "../translation-source.contract.ts";
import type {
  TranslationRequest,
  TranslationSource,
} from "../translation/translation-source.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "./fake-translation-source.ts";

describeTranslationSourceContract("FakeTranslationSource", (known) => {
  const source = new FakeTranslationSource();
  for (const [text, articles] of known) source.setArticles(text, articles);
  return Promise.resolve({ source, holdLookups: () => source.holdLookups() });
});

/** A request for the Word "bread". */
const BREAD: TranslationRequest = {
  text: "bread",
  kind: "word",
  context: "The bread is still warm.",
};

describe("FakeTranslationSource", () => {
  const { signal } = new AbortController();

  it("is what the test says it is", () => {
    const description = {
      id: "links",
      name: "Web dictionary",
      translates: ["word", "sentence"],
      shownIn: "browser-tab",
    } as const;

    expect(new FakeTranslationSource(description)).toMatchObject(description);
    expect(new FakeTranslationSource()).toMatchObject({
      id: "fake",
      name: "Fake dictionary",
      translates: ["word"],
      shownIn: "tab",
    });
  });

  it("answers not-found rather than found without articles", async () => {
    const source = new FakeTranslationSource();
    source.setArticles("bread", []);

    await expect(source.lookUp(BREAD, signal)).resolves.toEqual({
      kind: "not-found",
    });
  });

  it("fails a lookup with the Report it was told", async () => {
    const source = new FakeTranslationSource();
    const report = { code: "app.unexpected-error", params: {} } as const;
    source.fail("bread", report);

    await expect(source.lookUp(BREAD, signal)).resolves.toEqual({
      kind: "failed",
      report,
    });
  });

  it("rejects with the unexpected cause it was given", async () => {
    const source = new FakeTranslationSource();
    const cause = new TypeError("a bug");
    source.reject("bread", cause);

    await expect(source.lookUp(BREAD, signal)).rejects.toBe(cause);
  });

  it("shows the requests it got and whether each was cancelled", async () => {
    const source = new FakeTranslationSource();
    const controller = new AbortController();
    const quinoa: TranslationRequest = { ...BREAD, text: "quinoa" };

    await source.lookUp(BREAD, signal);
    const cancelled = source.lookUp(quinoa, controller.signal);
    controller.abort();
    await cancelled.catch(() => {});

    expect(
      source.lookups.map(({ request, signal }) => [request, signal.aborted]),
    ).toEqual([
      [BREAD, false],
      [quinoa, true],
    ]);
  });

  it("releases held lookups one by one", async () => {
    const source = new FakeTranslationSource();
    source.holdLookups();
    const answered: string[] = [];
    /** Looks the text up and notes it once answered, to show the order. */
    const lookUp = (text: string) =>
      source.lookUp({ ...BREAD, text }, signal).then(() => answered.push(text));

    const first = lookUp("bread");
    const second = lookUp("quinoa");
    source.lookups[1]?.release();
    await second;
    expect(answered).toEqual(["quinoa"]);

    source.lookups[0]?.release();
    await first;
    expect(answered).toEqual(["quinoa", "bread"]);
  });
});

describe("FakeTranslationSourceType", () => {
  it("lists the sources the test gives it, and tells of a new list", () => {
    const first = new FakeTranslationSource({ id: "a" });
    const second = new FakeTranslationSource({ id: "b" });
    const type = new FakeTranslationSourceType([first]);
    const seen: (readonly TranslationSource[])[] = [];
    type.sources.subscribe((sources) => seen.push(sources));

    type.setSources([second, first]);

    expect(type.id).toBe("fake");
    expect(seen).toEqual([[first], [second, first]]);
  });

  it("tells with each new list whether it was set as by another tab", () => {
    const type = new FakeTranslationSourceType();
    const seen: boolean[] = [];
    type.sources.subscribe(() => seen.push(type.isChangedElsewhere()));

    type.setSourcesElsewhere([new FakeTranslationSource()]);
    type.setSources([]);

    expect(seen).toEqual([false, true, false]);
  });
});
