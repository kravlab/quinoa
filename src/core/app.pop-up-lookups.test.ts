// The Tabs of the Translation pop-up and the lookups behind them (ARCH-16,
// ARCH-17), through the app.
import { describe, expect, it, vi } from "vitest";
import type { CommandCall } from "./commands.ts";
import { read } from "./observable.ts";
import { Superseded } from "./open-engine.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { clickWord, popUpOf, withWords } from "./testing/clicked-word.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "./testing/fake-translation-source.ts";
import type { PopUpTab, TabLookup } from "./translation/pop-up-tabs.ts";
import type { TranslationSource } from "./translation/translation-source.ts";

/** The app of `withWords` with these sources, each list a type of its own. */
const withSources = (
  ...types: (readonly TranslationSource[])[]
): Promise<AppHarness> =>
  withWords({
    translationSourceTypes: types.map(
      (sources) => new FakeTranslationSourceType(sources),
    ),
  });

/** The Tabs of the pop-up, which the test expects to be open. */
function tabsOf(harness: AppHarness): readonly PopUpTab[] {
  const popUp = popUpOf(harness);
  if (!popUp) throw new Error("The Translation pop-up is closed.");
  return popUp.tabs;
}

describe("the Tabs", () => {
  it("are the sources of all types in order", async () => {
    const harness = await withSources(
      [
        new FakeTranslationSource({ id: "a", name: "First" }),
        new FakeTranslationSource({ id: "b", name: "Second" }),
      ],
      [new FakeTranslationSource({ id: "c", name: "Third" })],
    );

    clickWord(harness, "panic");

    expect(tabsOf(harness)).toMatchObject([
      { id: "a", name: "First" },
      { id: "b", name: "Second" },
      { id: "c", name: "Third" },
    ]);
  });

  it("leave out a source of sentences and one shown in a browser tab", async () => {
    const harness = await withSources([
      new FakeTranslationSource({ id: "a", translates: ["sentence"] }),
      new FakeTranslationSource({ id: "b", shownIn: "browser-tab" }),
      new FakeTranslationSource({ id: "c", translates: ["sentence", "word"] }),
    ]);

    clickWord(harness, "panic");

    expect(tabsOf(harness).map(({ id }) => id)).toEqual(["c"]);
  });

  it("are the sources there are at the click", async () => {
    const type = new FakeTranslationSourceType();
    const harness = await withWords({ translationSourceTypes: [type] });
    clickWord(harness, "panic");

    type.setSources([new FakeTranslationSource({ id: "a" })]);

    expect(tabsOf(harness)).toEqual([]);
    clickWord(harness, "panic");
    expect(tabsOf(harness).map(({ id }) => id)).toEqual(["a"]);
  });
});

/** What the Tabs show now. */
const lookupsOf = (harness: AppHarness): TabLookup[] =>
  tabsOf(harness).map(({ lookup }) => read(lookup));

const RUNNING: TabLookup = { kind: "running" };
const NOT_FOUND: TabLookup = { kind: "not-found" };

describe("the lookups", () => {
  it("ask every source at once for the Word in its Cue", async () => {
    const sources = [
      new FakeTranslationSource({ id: "a" }),
      new FakeTranslationSource({ id: "b" }),
    ];
    const harness = await withSources(sources);

    clickWord(harness, "panic");

    const request = { text: "panic", kind: "word", context: "Don't panic" };
    for (const { lookups } of sources) {
      expect(lookups).toMatchObject([{ request }]);
    }
    expect(lookupsOf(harness)).toEqual([RUNNING, RUNNING]);
  });

  it("fill each Tab on its own", async () => {
    const slow = new FakeTranslationSource({ id: "a" });
    const fast = new FakeTranslationSource({ id: "b" });
    const article = { headword: "panic", contentType: "m", body: "Angst" };
    slow.setArticles("panic", [article]);
    const release = slow.holdLookups();
    const harness = await withSources([slow, fast]);

    clickWord(harness, "panic");
    await settled();
    expect(lookupsOf(harness)).toEqual([RUNNING, NOT_FOUND]);
    release();
    await settled();

    expect(lookupsOf(harness)).toEqual([
      { kind: "found", articles: [article] },
      NOT_FOUND,
    ]);
  });

  it("are cancelled without a trace by a click on another Word", async () => {
    const source = new FakeTranslationSource();
    source.holdLookups();
    const harness = await withSources([source]);
    clickWord(harness, "panic");
    const [before] = tabsOf(harness);

    clickWord(harness, "Don't");
    await settled();

    const [first, second] = source.lookups;
    expect(first?.signal.reason).toBeInstanceOf(Superseded);
    expect(read(before!.lookup)).toEqual(RUNNING);
    expect(second?.signal.aborted).toBe(false);
    expect(harness.logger.entries).toEqual([]);
  });

  it("change nothing when the answer comes only after the cancelling", async () => {
    const source = new FakeTranslationSource();
    // An answer that was already on its way.
    vi.spyOn(source, "lookUp").mockResolvedValue({ kind: "not-found" });
    const harness = await withSources([source]);
    clickWord(harness, "panic");
    const [before] = tabsOf(harness);

    clickWord(harness, "Don't");
    await settled();

    expect(read(before!.lookup)).toEqual(RUNNING);
    expect(lookupsOf(harness)).toEqual([NOT_FOUND]);
  });

  /** What runs `call` in an app. */
  const runs = (call: CommandCall) => (harness: AppHarness) =>
    harness.app.commands.run(call);

  it.each([
    { way: "the user", close: runs({ id: "pop.close" }) },
    { way: "playing", close: runs({ id: "play.toggle" }) },
    { way: "the end of the Cue", close: (h) => h.engine.seekTo(3500) },
    { way: "opening a video", close: (h) => h.open("Episode 2.mp4") },
  ] satisfies {
    way: string;
    close: (harness: AppHarness) => void | Promise<void>;
  }[])("are cancelled when the pop-up closes by $way", async ({ close }) => {
    const source = new FakeTranslationSource();
    source.holdLookups();
    const harness = await withSources([source]);
    clickWord(harness, "panic");

    await close(harness);
    await settled();

    expect(source.lookups[0]?.signal.reason).toBeInstanceOf(Superseded);
    expect(harness.logger.entries).toEqual([]);
  });
});

describe("a lookup that fails", () => {
  it("shows its code in the Tab and logs it", async () => {
    const source = new FakeTranslationSource();
    const report = { code: "play.failed", params: {} } as const;
    source.fail("panic", report);
    const harness = await withSources([source]);

    clickWord(harness, "panic");
    await settled();

    expect(lookupsOf(harness)).toEqual([{ kind: "failed", report }]);
    expect(harness.logger.entries).toMatchObject([report]);
    // As the catalog says about this code.
    expect(harness.notices).toEqual([]);
  });

  it("is an unexpected error when it rejects, also in its Tab", async () => {
    const broken = new FakeTranslationSource({ id: "a" });
    const works = new FakeTranslationSource({ id: "b" });
    const cause = new TypeError("a bug");
    broken.reject("panic", cause);
    const harness = await withSources([broken, works]);

    clickWord(harness, "panic");
    await settled();

    const report = { code: "app.unexpected-error", params: {} };
    expect(lookupsOf(harness)).toEqual([{ kind: "failed", report }, NOT_FOUND]);
    expect(harness.logger.entries).toEqual([
      { ...report, level: "error", cause },
    ]);
  });
});
