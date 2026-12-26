// How the Tabs of an open Translation pop-up follow the Translation sources
// (POP-10, ARCH-16), through the app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { Superseded } from "./open-engine.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import {
  clickWord,
  popUpOf,
  tabsOf,
  withWords,
} from "./testing/clicked-word.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "./testing/fake-translation-source.ts";

/** A source with this id. */
const source = (id: string) => new FakeTranslationSource({ id });

/** The app of `withWords` whose sources are those of `type`, one per id at first. */
async function withSourcesOf(...ids: string[]) {
  const type = new FakeTranslationSourceType(ids.map(source));
  const harness = await withWords({ translationSourceTypes: [type] });
  return { harness, type };
}

/** The ids of the Tabs in order. */
const idsOf = (harness: AppHarness) => tabsOf(harness).map(({ id }) => id);

/** The id of the Tab that is open until the user chooses one. */
const openTabOf = (harness: AppHarness) => read(popUpOf(harness)!.openTab);

describe("the Tab that is open until the user chooses one (POP-10)", () => {
  it("is none without Tabs", async () => {
    const { harness } = await withSourcesOf();

    clickWord(harness, "panic");

    expect(openTabOf(harness)).toBeNull();
  });

  it("is the first there is now while all of them look the Word up", async () => {
    const { harness, type } = await withSourcesOf("a", "b");
    clickWord(harness, "panic");
    expect(openTabOf(harness)).toBe("a");

    type.setSources([source("b"), source("c")]);

    expect(openTabOf(harness)).toBe("b");
  });

  it("gives way to the next one that has a result or runs, when its lookup finds nothing or fails", async () => {
    const [nothing, fails, finds] = [source("a"), source("b"), source("c")];
    fails.fail("panic", { code: "play.failed", params: {} });
    finds.setArticles("panic", [{ headword: "panic", contents: [] }]);
    for (const each of [nothing, fails, finds]) each.holdLookups();
    const type = new FakeTranslationSourceType([nothing, fails, finds]);
    const harness = await withWords({ translationSourceTypes: [type] });
    clickWord(harness, "panic");
    const seen = [openTabOf(harness)];

    for (const { lookups } of [nothing, fails, finds]) {
      lookups[0]!.release();
      await settled();
      seen.push(openTabOf(harness));
    }

    expect(seen).toEqual(["a", "b", "c", "c"]);
  });

  it("is the first again when none has a result", async () => {
    const { harness } = await withSourcesOf("a", "b");

    clickWord(harness, "panic");
    await settled();

    expect(openTabOf(harness)).toBe("a");
  });
});

describe("a source that stays, known by its id", () => {
  it("keeps its Tab and its lookup, also in another place", async () => {
    const { harness, type } = await withSourcesOf("a", "b");
    clickWord(harness, "panic");
    const [a, b] = tabsOf(harness);
    // Every change of the list makes new objects for all of its sources.
    const [newB, newA] = [source("b"), source("a")];

    type.setSources([newB, newA]);

    const now = tabsOf(harness);
    expect(now).toHaveLength(2);
    expect(now[0]).toBe(b);
    expect(now[1]).toBe(a);
    expect([...newA.lookups, ...newB.lookups]).toEqual([]);
  });

  it("changes nothing when all of them stay in their places", async () => {
    const { harness, type } = await withSourcesOf("a", "b");
    clickWord(harness, "panic");
    const before = tabsOf(harness);

    type.setSources([source("a"), source("b")]);

    expect(tabsOf(harness)).toBe(before);
  });
});

describe("a source that goes while the pop-up is open", () => {
  it("takes its Tab along and cancels its lookup alone, without a trace (ARCH-23)", async () => {
    const [a, b] = [source("a"), source("b")];
    a.holdLookups();
    b.holdLookups();
    const type = new FakeTranslationSourceType([a, b]);
    const harness = await withWords({ translationSourceTypes: [type] });
    clickWord(harness, "panic");
    const [gone] = tabsOf(harness);

    type.setSources([b]);
    await settled();

    expect(idsOf(harness)).toEqual(["b"]);
    expect(a.lookups[0]?.signal.reason).toBeInstanceOf(Superseded);
    expect(b.lookups[0]?.signal.aborted).toBe(false);
    expect(read(gone!.lookup)).toEqual({ kind: "running" });
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("a source that is new while the pop-up is open", () => {
  it("gets a Tab in its place, where the Word is looked up", async () => {
    const { harness, type } = await withSourcesOf("a", "c");
    clickWord(harness, "panic");
    const added = source("b");

    type.setSources([source("a"), added, source("c")]);
    await settled();

    expect(idsOf(harness)).toEqual(["a", "b", "c"]);
    const request = { text: "panic", kind: "word", context: "Don't panic" };
    expect(added.lookups).toMatchObject([{ request }]);
    expect(read(tabsOf(harness)[1]!.lookup)).toEqual({ kind: "not-found" });
  });

  it("is not asked for a Word whose pop-up has closed", async () => {
    const { harness, type } = await withSourcesOf("a");
    clickWord(harness, "panic");
    harness.app.commands.run({ id: "pop.close" });
    const added = source("b");

    type.setSources([source("a"), added]);

    expect(added.lookups).toEqual([]);
  });
});
