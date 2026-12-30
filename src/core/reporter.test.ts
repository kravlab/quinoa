import { describe, expect, it } from "vitest";
import type { CodeId } from "./codes.ts";
import { createNotices, type Notices } from "./notices.ts";
import { read } from "./observable.ts";
import { createReporter } from "./reporter.ts";
import { RecordingLogger } from "./testing/recording-logger.ts";

/** A reporter with what it writes to. */
function setUp() {
  const logger = new RecordingLogger();
  const notices = createNotices();
  return { logger, notices, reporter: createReporter({ logger, notices }) };
}

/** The codes of the visible Notices, top first. */
function codesShown(notices: Notices): CodeId[] {
  return read(notices.visible).map((notice) => notice.code);
}

describe("createReporter", () => {
  it("logs a report with the level of its code, its parameters and cause", () => {
    const { logger, reporter } = setUp();
    const cause = new Error("no codec");

    reporter.report(
      {
        code: "open.video-cannot-open",
        params: { file: "a.mkv", reason: "unsupported" },
      },
      cause,
    );
    reporter.report({
      code: "open.files-ignored",
      params: { names: ["b.txt"] },
    });

    expect(logger.entries).toEqual([
      {
        code: "open.video-cannot-open",
        level: "error",
        params: { file: "a.mkv", reason: "unsupported" },
        cause,
      },
      {
        code: "open.files-ignored",
        level: "warning",
        params: { names: ["b.txt"] },
      },
    ]);
  });

  it("gives a Notice for a code that has one", () => {
    const { notices, reporter } = setUp();

    reporter.report({ code: "open.no-single-video", params: {} });

    expect(codesShown(notices)).toEqual(["open.no-single-video"]);
  });

  it("only logs a report when it is told so, as any other in the log (ERR-17)", () => {
    const { logger, notices, reporter } = setUp();

    reporter.logOnly({ code: "store.not-persisted", params: {} });

    expect(codesShown(notices)).toEqual([]);
    expect(logger.entries).toEqual([
      { code: "store.not-persisted", level: "warning", params: {} },
    ]);
  });

  it("gives a once-per-series code one Notice and logs every failure", () => {
    const { logger, notices, reporter } = setUp();

    reporter.report({ code: "app.unexpected-error", params: {} });
    notices.closeAll("app.unexpected-error");
    reporter.report({ code: "app.unexpected-error", params: {} });

    expect(codesShown(notices)).toEqual([]);
    expect(logger.entries).toHaveLength(2);
  });

  it("gives a Notice again for the first failure after a success", () => {
    const { notices, reporter } = setUp();
    reporter.report({ code: "app.unexpected-error", params: {} });
    notices.closeAll("app.unexpected-error");

    reporter.attempt("app.unexpected-error").succeeded();
    reporter.report({ code: "app.unexpected-error", params: {} });

    expect(codesShown(notices)).toEqual(["app.unexpected-error"]);
  });

  it("keeps a series open when its code was reported during the attempt", () => {
    const { notices, reporter } = setUp();
    reporter.report({ code: "app.unexpected-error", params: {} });
    notices.closeAll("app.unexpected-error");

    const attempt = reporter.attempt("app.unexpected-error");
    reporter.report({ code: "app.unexpected-error", params: {} });
    attempt.succeeded();
    reporter.report({ code: "app.unexpected-error", params: {} });

    expect(codesShown(notices)).toEqual([]);
  });

  it("tells an attempt whether its code was reported since it began", () => {
    const { reporter } = setUp();
    reporter.report({ code: "app.unexpected-error", params: {} });
    const older = reporter.attempt("app.unexpected-error");
    reporter.report({ code: "app.unexpected-error", params: {} });
    const newer = reporter.attempt("app.unexpected-error");

    expect(older.succeeded()).toBe(false);
    expect(newer.succeeded()).toBe(true);
  });

  it("keeps a series open when another code succeeds", () => {
    const { notices, reporter } = setUp();
    reporter.report({ code: "app.unexpected-error", params: {} });
    notices.closeAll("app.unexpected-error");

    reporter.attempt("open.files-ignored").succeeded();
    reporter.report({ code: "app.unexpected-error", params: {} });

    expect(codesShown(notices)).toEqual([]);
  });

  it("gives a code without the series rule a Notice every time", () => {
    const { notices, reporter } = setUp();
    reporter.report({ code: "open.no-single-video", params: {} });
    notices.closeAll("open.no-single-video");

    reporter.report({ code: "open.no-single-video", params: {} });

    expect(codesShown(notices)).toEqual(["open.no-single-video"]);
  });

  it("closes the Notices of a code, only those with the given parameters", () => {
    const { notices, reporter } = setUp();
    for (const dictionary of ["a", "b"]) {
      reporter.report({
        code: "dict.hunspell-unusable",
        params: { dictionary, name: dictionary, reason: "damaged" },
      });
    }

    reporter.closeNotices("dict.hunspell-unusable", { dictionary: "a" });
    expect(read(notices.visible).map(({ params }) => params)).toEqual([
      { dictionary: "b", name: "b", reason: "damaged" },
    ]);

    reporter.closeNotices("dict.hunspell-unusable");
    expect(codesShown(notices)).toEqual([]);
  });

  it("gives the open Notices of a code new parameters", () => {
    const { notices, reporter } = setUp();
    reporter.report({
      code: "build.new-version",
      params: { videoOpen: false },
    });

    reporter.updateNotices("build.new-version", { videoOpen: true });

    expect(read(notices.visible).map(({ params }) => params)).toEqual([
      { videoOpen: true },
    ]);
  });
});
