// How the Tabs of an open Translation pop-up follow the Translation sources that
// another tab has changed (POP-27), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { Superseded } from "./open-engine.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import {
  clickWord,
  openTabOf,
  tabsOf,
  withWords,
} from "./testing/clicked-word.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "./testing/fake-translation-source.ts";

/** A source with this id, an import of `original`, that does not find "panic". */
const missing = (id: string, original = id) =>
  new FakeTranslationSource({ id, original });

/** The same, but it finds "panic". */
function finding(id: string, original?: string): FakeTranslationSource {
  const source = missing(id, original);
  source.setArticles("panic", [{ headword: "panic", contents: [] }]);
  return source;
}

/** The app of `withWords` with these sources, and "panic" looked up in them. */
async function withLookedUp(...sources: FakeTranslationSource[]) {
  const type = new FakeTranslationSourceType(sources);
  const harness = await withWords({ translationSourceTypes: [type] });
  clickWord(harness, "panic");
  await settled();
  return { harness, type };
}

/** The ids of the Tabs in order, each with how its lookup stands. */
const shownIn = (harness: AppHarness) =>
  tabsOf(harness).map(({ id, lookup }) => `${id} ${read(lookup).kind}`);

describe("a source that another tab takes away", () => {
  it("leaves its Tab in its place when that has found an article", async () => {
    const [a, b, c] = [finding("a"), finding("b"), finding("c")];
    const { harness, type } = await withLookedUp(a, b, c);
    const before = tabsOf(harness);

    type.setSourcesElsewhere([a, c]);

    expect(shownIn(harness)).toEqual(["a found", "b found", "c found"]);
    expect(tabsOf(harness)[1]).toBe(before[1]);
  });

  it.each(["not-found", "failed", "running"])(
    "takes its Tab along, with its lookup, when that is: %s",
    async (kind) => {
      const [a, b] = [missing("a"), missing("b")];
      if (kind === "failed") {
        a.fail("panic", {
          code: "play.failed",
          params: { file: "Episode 1.mp4" },
        });
      }
      if (kind === "running") a.holdLookups();
      const { harness, type } = await withLookedUp(a, b);
      expect(shownIn(harness)).toEqual([`a ${kind}`, "b not-found"]);

      type.setSourcesElsewhere([b]);

      expect(shownIn(harness)).toEqual(["b not-found"]);
      expect(a.lookups[0]!.signal.reason).toBeInstanceOf(Superseded);
    },
  );

  it("is not there any more for the next Word, whose Tabs are those of the sources", async () => {
    const [a, b] = [finding("a"), finding("b")];
    const { harness, type } = await withLookedUp(a, b);
    type.setSourcesElsewhere([b]);

    clickWord(harness, "Don't");

    expect(shownIn(harness)).toEqual(["b running"]);
  });
});

describe("a Tab that stays only for its article", () => {
  /** The Tabs "a" to "d", of which "b" and "c" have lost their sources. */
  async function withTwoLeft() {
    const [a, d] = [finding("a"), finding("d")];
    const { harness, type } = await withLookedUp(
      a,
      finding("b"),
      finding("c"),
      d,
    );
    type.setSourcesElsewhere([a, d]);
    return { harness, type, a, d };
  }

  it("moves with the Tab that was before it", async () => {
    const { harness, type, a, d } = await withTwoLeft();

    type.setSourcesElsewhere([d, missing("e"), a]);
    await settled();

    expect(shownIn(harness)).toEqual([
      "d found",
      "e not-found",
      "a found",
      "b found",
      "c found",
    ]);
  });

  it("is not taken by a change of this tab, and is the first when all before it have gone", async () => {
    const { harness, type, d } = await withTwoLeft();

    type.setSources([d]);

    expect(shownIn(harness)).toEqual(["b found", "c found", "d found"]);
  });

  it("is there also without any source", async () => {
    const { harness, type } = await withLookedUp(finding("a"));

    type.setSourcesElsewhere([]);

    expect(shownIn(harness)).toEqual(["a found"]);
    expect(openTabOf(harness)).toBe("a");
  });

  it.each([
    { name: "its source is back", back: finding("b") },
    { name: "a new import of the same comes", back: finding("b2", "b") },
  ])(
    "is that of a source again when $name, and gets no second one",
    async ({ back }) => {
      const [a, b] = [finding("a"), finding("b")];
      const { harness, type } = await withLookedUp(a, b);
      const [tabOfA, tabOfB] = tabsOf(harness);
      type.setSourcesElsewhere([a]);

      type.setSourcesElsewhere([back, a]);

      const now = tabsOf(harness);
      expect(now).toHaveLength(2);
      expect(now[0]).toBe(tabOfB);
      expect(now[1]).toBe(tabOfA);
      expect(back.lookups).toHaveLength(0);

      // It has a source again, and goes with it.
      type.setSources([a]);

      expect(shownIn(harness)).toEqual(["a found"]);
    },
  );

  it("is that of its source again also when this tab brings that back", async () => {
    const [a, b] = [finding("a"), finding("b")];
    const { harness, type } = await withLookedUp(a, b);
    const before = tabsOf(harness);
    type.setSourcesElsewhere([a]);

    type.setSources([a, b]);

    expect(tabsOf(harness)).toBe(before);
    expect(b.lookups).toHaveLength(1);
  });
});

describe("a source that another tab replaces (DICT-31)", () => {
  it("leaves its Tab with an article to the new one, which is not asked", async () => {
    const [a, b] = [finding("a"), finding("b")];
    const { harness, type } = await withLookedUp(a, b);
    const before = tabsOf(harness);
    const next = finding("a2", "a");

    type.setSourcesElsewhere([next, b]);

    expect(tabsOf(harness)).toBe(before);
    expect(next.lookups).toEqual([]);
  });

  it("has a new Tab in the place of its own without an article, also before one that stays", async () => {
    const [a, b, c] = [finding("a"), missing("b"), finding("c")];
    const { harness, type } = await withLookedUp(a, b, c);
    const next = finding("b2", "b");

    type.setSourcesElsewhere([a, next]);

    expect(shownIn(harness)).toEqual(["a found", "b2 running", "c found"]);
    await settled();
    expect(shownIn(harness)).toEqual(["a found", "b2 found", "c found"]);
  });

  it("has a new Tab also in the place of one with an article when this tab replaces it (POP-26)", async () => {
    const [a, b] = [finding("a"), finding("b")];
    const { harness, type } = await withLookedUp(a, b);

    type.setSources([finding("a2", "a"), b]);

    expect(shownIn(harness)).toEqual(["a2 running", "b found"]);
  });
});

describe("the open Tab (POP-27)", () => {
  it("follows the usual rule through the changes of this tab while no other tab has made one", async () => {
    const [b, c] = [finding("b"), finding("c")];
    const { harness, type } = await withLookedUp(b, c);

    type.setSources([c, b]);

    expect(openTabOf(harness)).toBe("c");
  });

  it("stays the open one with an article, also when one before it finds something, and when this tab then changes the sources", async () => {
    const [b, c] = [finding("b"), finding("c")];
    const { harness, type } = await withLookedUp(b, c);
    const added = finding("a");

    type.setSourcesElsewhere([added, c, b]);

    expect(openTabOf(harness)).toBe("b");
    await settled();
    expect(shownIn(harness)).toEqual(["a found", "c found", "b found"]);
    expect(openTabOf(harness)).toBe("b");

    type.setSources([c, b]);

    expect(openTabOf(harness)).toBe("b");
  });

  it("is chosen by the usual rule once this tab has taken it away, also when it then comes back", async () => {
    const [b, c] = [finding("b"), finding("c")];
    const { harness, type } = await withLookedUp(b, c);
    type.setSourcesElsewhere([c, b]);
    expect(openTabOf(harness)).toBe("b");

    type.setSources([c]);

    expect(openTabOf(harness)).toBe("c");

    type.setSources([c, b]);

    expect(openTabOf(harness)).toBe("c");
  });
});
