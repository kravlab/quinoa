// Looking a Word up again in a Tab whose lookup has failed (POP-13), through the
// app.
import { describe, expect, it } from "vitest";
import { read } from "./observable.ts";
import { Superseded } from "./open-engine.ts";
import { settled, type AppHarness } from "./testing/app-harness.ts";
import { clickWord, tabsOf, withWords } from "./testing/clicked-word.ts";
import {
  FakeTranslationSource,
  FakeTranslationSourceType,
} from "./testing/fake-translation-source.ts";

const REPORT = {
  code: "play.failed",
  params: { file: "Episode 1.mp4" },
} as const;

/** The app of `withWords` with one source, and "panic" clicked, which it fails. */
async function withFailedLookup() {
  const source = new FakeTranslationSource({ id: "a" });
  source.fail("panic", REPORT);
  const type = new FakeTranslationSourceType([source]);
  const harness = await withWords({ translationSourceTypes: [type] });
  clickWord(harness, "panic");
  await settled();
  return { harness, source, type };
}

/** Runs the command that repeats the lookup in the Tab "a". */
const retry = ({ app }: AppHarness) =>
  app.commands.run({ id: "pop.retry-lookup", args: { dictionary: "a" } });

describe("pop.retry-lookup", () => {
  it("starts no second lookup next to one that runs", async () => {
    const { harness, source } = await withFailedLookup();

    retry(harness);
    retry(harness);

    expect(source.lookups).toHaveLength(2);
    await settled();
    expect(read(tabsOf(harness)[0]!.lookup)).toEqual({
      kind: "failed",
      report: REPORT,
    });
  });

  it("asks the source that has the id of the Tab now", async () => {
    const { harness, source, type } = await withFailedLookup();
    const replaced = new FakeTranslationSource({ id: "a" });
    type.setSources([replaced]);

    retry(harness);

    expect(source.lookups).toHaveLength(1);
    const request = { text: "panic", kind: "word", context: "Don't panic" };
    expect(replaced.lookups).toMatchObject([{ request }]);
  });

  it("is cancelled without a trace when its source goes, as the first lookup is (ARCH-23)", async () => {
    const { harness, source, type } = await withFailedLookup();
    const [tab] = tabsOf(harness);
    source.holdLookups();
    const logged = harness.logger.entries.length;
    retry(harness);

    type.setSources([]);
    await settled();

    expect(source.lookups[1]?.signal.reason).toBeInstanceOf(Superseded);
    expect(read(tab!.lookup)).toEqual({ kind: "running" });
    expect(harness.logger.entries).toHaveLength(logged);
  });

  it("does nothing in a Tab that found nothing, or without such a Tab", async () => {
    const other = new FakeTranslationSource({ id: "b" });
    const { harness, source, type } = await withFailedLookup();
    type.setSources([other]);
    await settled();

    retry(harness);
    harness.app.commands.run({
      id: "pop.retry-lookup",
      args: { dictionary: "b" },
    });

    expect(source.lookups).toHaveLength(1);
    expect(other.lookups).toHaveLength(1);
    expect(read(tabsOf(harness)[0]!.lookup)).toEqual({ kind: "not-found" });
  });

  it("does nothing once the pop-up has closed", async () => {
    const { harness, source } = await withFailedLookup();
    harness.app.commands.run({ id: "pop.close" });

    retry(harness);

    expect(source.lookups).toHaveLength(1);
  });
});
