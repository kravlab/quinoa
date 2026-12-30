// What becomes of a picked subtitle file (SUB-6 to SUB-18).
import { describe, expect, it } from "vitest";
import type { PickedFile } from "../file-access.ts";
import { createNotices } from "../notices.ts";
import { createReporter } from "../reporter.ts";
import { FakeCharsetDetector } from "../testing/fake-charset-detector.ts";
import { FakePickedFile } from "../testing/fake-picked-file.ts";
import { FakeTextDecoding } from "../testing/fake-text-decoding.ts";
import { RecordingLogger } from "../testing/recording-logger.ts";
import { loadTrackSource } from "./load.ts";

const SRT = "1\n00:00:01,000 --> 00:00:02,000\nHello\n";

/** A picked file holding `text` in UTF-8. */
const fileOf = (name: string, text: string) =>
  new FakePickedFile(name, new TextEncoder().encode(text));

/** Loads files for a test, which sees what was logged and can give up. */
function setUp() {
  const logger = new RecordingLogger();
  const reporter = createReporter({ logger, notices: createNotices() });
  const cancel = new AbortController();
  /** Loads the file for Track 2 with fake decoding, until `cancel` gives it up. */
  const load = (file: PickedFile) =>
    loadTrackSource(file, {
      track: 2,
      subtitleDecoding: {
        textDecoding: new FakeTextDecoding(),
        charsetDetector: new FakeCharsetDetector(),
      },
      reporter,
      signal: cancel.signal,
    });
  return { load, logger, cancel };
}

describe("loadTrackSource()", () => {
  it("gives the bytes, how they were decoded and the Cues (SUB-6)", async () => {
    const { load, logger } = setUp();

    const loaded = await load(fileOf("film.srt", SRT));

    expect(loaded).toMatchObject({
      source: {
        track: 2,
        fileName: "film.srt",
        bytes: new TextEncoder().encode(SRT),
        format: { id: "srt" },
      },
      reading: {
        encoding: { encoding: "UTF-8", chosenBy: "utf-8" },
        cues: [{ startMs: 1000, endMs: 2000, runs: [{ text: "Hello" }] }],
        problems: [],
      },
    });
    expect(logger.entries).toEqual([]);
  });

  it("rejects a file above 10 MiB before reading it (SUB-10)", async () => {
    const { load, logger } = setUp();
    let reads = 0;

    const loaded = await load({
      name: "film.srt",
      size: 10 * 1024 * 1024 + 1,
      read: () => Promise.resolve(new Uint8Array([(reads += 1)])),
    });

    expect(loaded).toBeNull();
    expect(reads).toBe(0);
    expect(logger.entries).toMatchObject([
      { code: "sub.too-large", params: { file: "film.srt" } },
    ]);
  });

  it("reads all of a file of exactly 10 MiB (SUB-10)", async () => {
    const { load, logger } = setUp();
    const reads: number[][] = [];

    const loaded = await load({
      name: "film.srt",
      size: 10 * 1024 * 1024,
      read(offset, length) {
        reads.push([offset, length]);
        return Promise.resolve(new TextEncoder().encode(SRT));
      },
    });

    expect(loaded?.reading.cues).toHaveLength(1);
    expect(reads).toEqual([[0, 10 * 1024 * 1024]]);
    expect(logger.entries).toEqual([]);
  });

  it("reports a file that cannot be read, with the cause (SUB-12)", async () => {
    const { load, logger } = setUp();
    const file = fileOf("film.srt", SRT);
    const cause = new Error("deleted");
    file.makeUnreadable(cause);

    await expect(load(file)).resolves.toBeNull();

    expect(logger.entries).toMatchObject([
      { code: "sub.file-not-readable", params: { file: "film.srt" }, cause },
    ]);
  });

  it("rejects a file that no format takes (SUB-9, SUB-12)", async () => {
    const { load, logger } = setUp();

    const loaded = await load(fileOf("notes.txt", "Hello\n"));

    expect(loaded).toBeNull();
    expect(logger.entries).toMatchObject([
      { code: "sub.format-not-recognized", params: { file: "notes.txt" } },
    ]);
  });

  it.each([
    { kind: "no text", text: "" },
    { kind: "only a broken block", text: "Hello\n" },
  ])(
    "loads a file with $kind as empty and calls it unparsable (SUB-14)",
    async ({ text }) => {
      const { load } = setUp();

      const loaded = await load(fileOf("film.srt", text));

      expect(loaded?.source.bytes).toEqual(new TextEncoder().encode(text));
      expect(loaded?.reading.cues).toEqual([]);
      // Also with a skipped block, which is not "partly" skipped then.
      expect(loaded?.reading.problems).toEqual([
        { code: "sub.unparsable", params: { track: 2, file: "film.srt" } },
      ]);
    },
  );

  it("loads the good Cues and counts the broken blocks (SUB-18)", async () => {
    const { load } = setUp();
    const broken = "00:00:03,000 -> 00:00:04,000\nLost\n";

    const good = "00:00:05,000 --> 00:00:06,000\nMore\n";

    const loaded = await load(
      fileOf("film.srt", [SRT, broken, good, broken].join("\n")),
    );

    expect(loaded?.reading.cues).toHaveLength(2);
    expect(loaded?.reading.problems).toEqual([
      {
        code: "sub.partly-skipped",
        params: { track: 2, file: "film.srt", count: 2, firstLine: 5 },
      },
    ]);
  });

  it.each([
    { read: "succeeds", cause: null },
    { read: "fails", cause: new Error("gone") },
  ])(
    "gives nothing and says nothing once it was given up, when the read $read",
    async ({ cause }) => {
      const { load, logger, cancel } = setUp();
      // A file that gives a report when it is not given up.
      const file = fileOf("notes.txt", "");
      if (cause) file.makeUnreadable(cause);

      const loading = load(file);
      cancel.abort();

      await expect(loading).resolves.toBeNull();
      expect(logger.entries).toEqual([]);
    },
  );
});
