// The text of every code: what happened, and what to do about it (ERR-16).
import { describe, expect, it } from "vitest";

import { importFailedText, reportText } from "./report-text.ts";

describe("importFailedText", () => {
  it.each([
    ["incomplete", "Import failed: some of the files are missing"],
    ["damaged", "Import failed: the files are damaged"],
    ["unsupported-version", "Import failed: the version is not supported"],
    ["unreadable", "Import failed: a file cannot be read"],
    ["storage-full", "Import failed: storage full"],
  ] as const)(
    "says on the row of a dictionary: %s (DICT-8)",
    (reason, text) => {
      expect(
        importFailedText({
          code: "dict.import-failed",
          params: { dictionary: "id-1", name: "cs-en", reason },
        }),
      ).toBe(text);
    },
  );
});

describe("reportText", () => {
  it.each([
    ["too-many-forms", "too many forms"],
    ["damaged", "the Hunspell files are damaged"],
    ["unreadable", "the Hunspell files could not be read"],
  ] as const)(
    "says why a dictionary was imported without word forms: %s (ERR-20)",
    (reason, why) => {
      const params = { dictionary: "id-1", name: "Czech", reason };

      expect(reportText({ code: "dict.hunspell-unusable", params })).toBe(
        `“Czech” was imported without word forms: ${why}.`,
      );
    },
  );

  it("says that not exactly one video was picked", () => {
    expect(reportText({ code: "open.no-single-video", params: {} })).toBe(
      "The picked files contain no video or more than one. Pick exactly one video.",
    );
  });

  it("names the only file that was ignored", () => {
    expect(
      reportText({ code: "open.files-ignored", params: { names: ["a.srt"] } }),
    ).toBe("This picked file was ignored: a.srt");
  });

  it("names every file that was ignored", () => {
    expect(
      reportText({
        code: "open.files-ignored",
        params: { names: ["a.srt", "notes.txt", "cover.jpg"] },
      }),
    ).toBe("These picked files were ignored: a.srt, notes.txt, cover.jpg");
  });

  it("says that the browser does not support the format of a video", () => {
    expect(
      reportText({
        code: "open.video-cannot-open",
        params: { file: "Episode 1.mkv", reason: "unsupported" },
      }),
    ).toBe(
      "“Episode 1.mkv” cannot be opened: the browser does not support its format.",
    );
  });

  it("says that the file of a video cannot be read", () => {
    expect(
      reportText({
        code: "open.video-cannot-open",
        params: { file: "Episode 1.mp4", reason: "unreadable" },
      }),
    ).toBe(
      "“Episode 1.mp4” cannot be opened: the file cannot be read. Check that it was not moved or deleted.",
    );
  });

  it("says what is missing without the saved state of a video", () => {
    expect(
      reportText({
        code: "open.state-unavailable",
        params: { file: "Episode 1.mp4" },
      }),
    ).toBe(
      "The saved state of “Episode 1.mp4” could not be used. Its position and subtitles are not restored and will not be saved.",
    );
  });

  it("says that playback failed and what may be wrong with the file", () => {
    expect(
      reportText({ code: "play.failed", params: { file: "Episode 1.mp4" } }),
    ).toBe(
      "Playback of “Episode 1.mp4” failed. The file may be damaged or no longer readable.",
    );
  });

  it("names the Audio track that could not be played", () => {
    const params = { number: 2, language: "en", name: "Dub" };

    expect(reportText({ code: "play.audio-track-failed", params })).toBe(
      "The audio track “English · Dub” could not be played.",
    );
  });

  it.each([
    {
      code: "sub.file-not-readable",
      text: "“a.srt” cannot be loaded: the file cannot be read. Check that it was not moved or deleted.",
    },
    {
      code: "sub.format-not-recognized",
      text: "“a.srt” cannot be loaded: its subtitle format is not recognized. Pick an SRT file.",
    },
    {
      code: "sub.too-large",
      text: "“a.srt” cannot be loaded: it is too large for a subtitle file. Check that it is the right file.",
    },
  ] as const)("says what went wrong with a file: $code", ({ code, text }) => {
    expect(reportText({ code, params: { file: "a.srt" } })).toBe(text);
  });

  it.each([
    {
      code: "sub.unparsable",
      text: "No subtitles could be read from “a.srt” in Track 1. Check that it is an SRT file and is not damaged.",
    },
    {
      code: "sub.wrong-encoding",
      text: "“a.srt” in Track 1 may have been read in the wrong encoding. If its text looks wrong, choose another one.",
    },
  ] as const)("says what is wrong with a track: $code", ({ code, text }) => {
    expect(reportText({ code, params: { track: 1, file: "a.srt" } })).toBe(
      text,
    );
  });

  it("says where the only broken block was skipped", () => {
    expect(
      reportText({
        code: "sub.partly-skipped",
        params: { track: 1, file: "a.srt", count: 1, firstLine: 7 },
      }),
    ).toBe("One broken block of “a.srt” in Track 1 was skipped, at line 7.");
  });

  it("says how many broken blocks were skipped and where the first is", () => {
    expect(
      reportText({
        code: "sub.partly-skipped",
        params: { track: 2, file: "a.srt", count: 3, firstLine: 7 },
      }),
    ).toBe(
      "3 broken blocks of “a.srt” in Track 2 were skipped, the first at line 7.",
    );
  });

  it.each([
    {
      reason: "incomplete",
      text: "“cs-en” was not imported: some of its files are missing. Pick its .ifo, .idx and .dict files together.",
    },
    {
      reason: "damaged",
      text: "“cs-en” was not imported: its files are damaged. Get a new copy of them.",
    },
    {
      reason: "unsupported-version",
      text: "“cs-en” was not imported: the version of its format is not supported. Pick a StarDict dictionary of version 2.4.2 or 3.0.0.",
    },
    {
      reason: "unreadable",
      text: "“cs-en” was not imported: one of its files cannot be read. Check that it was not moved or deleted.",
    },
    {
      reason: "storage-full",
      text: "“cs-en” was not imported: storage full. Free up some disk space.",
    },
  ] as const)(
    "says why a dictionary was not imported: $reason (DICT-8)",
    ({ reason, text }) => {
      const params = { dictionary: "id-1", name: "cs-en", reason };
      expect(reportText({ code: "dict.import-failed", params })).toBe(text);
    },
  );

  // A megabyte is a million bytes. The needed space is rounded up and the free
  // space down, so that a refusal never shows two equal numbers.
  it.each([
    { neededBytes: 40_000_000, freeBytes: 12_000_000, needed: 40, free: 12 },
    { neededBytes: 5_000_000, freeBytes: 4_999_999, needed: 5, free: 4 },
    { neededBytes: 4_000_001, freeBytes: 4_000_000, needed: 5, free: 4 },
    { neededBytes: 300, freeBytes: 0, needed: 1, free: 0 },
  ])(
    "says that $neededBytes bytes are needed and $freeBytes free (ERR-20)",
    ({ needed, free, ...params }) => {
      expect(reportText({ code: "dict.not-enough-space", params })).toBe(
        `Not enough space to import the picked dictionaries: ${needed} MB needed, ${free} MB free. Free up some disk space.`,
      );
    },
  );

  it("says in the Tab of a dictionary that it could not be read (POP-13)", () => {
    const params = { dictionary: "id-1" };
    expect(reportText({ code: "dict.not-readable", params })).toBe(
      "Dictionary could not be read",
    );
  });

  it.each(["Czech", null])(
    "says on the row of a dictionary that it is damaged, also without its name: %s (DICT-20)",
    (name) => {
      const params = { dictionary: "id-1", name };
      expect(reportText({ code: "dict.damaged", params })).toBe(
        "Damaged, import again",
      );
    },
  );

  it("says that there are no dictionaries and what may help (STORE-19)", () => {
    expect(reportText({ code: "dict.unavailable", params: {} })).toBe(
      "Dictionaries are unavailable: their storage cannot be opened. Close other Quinoa windows, then reload the page.",
    );
  });

  it("says that data can be deleted, and hints to install the app (STORE-18)", () => {
    expect(reportText({ code: "store.not-persisted", params: {} })).toBe(
      "The browser may delete the dictionaries and saved progress when disk space is low. Install the app to help keep them.",
    );
  });

  it("says that nothing will be saved", () => {
    expect(reportText({ code: "store.settings-not-saved", params: {} })).toBe(
      "Settings and progress will not be saved.",
    );
  });

  it.each([
    {
      reason: "storage-full",
      text: "The latest change was not saved: storage full. Free up some disk space.",
    },
    { reason: "other", text: "The latest change was not saved." },
  ] as const)(
    "says that a change was not saved, for the reason $reason",
    ({ reason, text }) => {
      expect(
        reportText({ code: "store.state-not-saved", params: { reason } }),
      ).toBe(text);
    },
  );

  it("says that a new version is available (BUILD-12)", () => {
    const params = { videoOpen: false };
    expect(reportText({ code: "build.new-version", params })).toBe(
      "New version available.",
    );
  });

  it("adds that an open video has to be picked again (BUILD-12)", () => {
    const params = { videoOpen: true };
    expect(reportText({ code: "build.new-version", params })).toBe(
      "New version available. After the reload you will have to pick the video again.",
    );
  });

  it("asks to close the other windows (BUILD-16)", () => {
    expect(reportText({ code: "build.close-other-windows", params: {} })).toBe(
      "Close other Quinoa windows.",
    );
  });

  it("says which version was built (BUILD-23)", () => {
    const params = { version: "0123abc" };
    expect(reportText({ code: "build.version", params })).toBe(
      "Build version: 0123abc",
    );
  });

  it("says no more about an unexpected error than that there was one", () => {
    expect(reportText({ code: "app.unexpected-error", params: {} })).toBe(
      "Something went wrong.",
    );
  });
});
