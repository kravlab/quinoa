// The text of every code: what happened, and what to do about it (ERR-16).
import { describe, expect, it } from "vitest";

import { reportText } from "./report-text.ts";

describe("reportText", () => {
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
    expect(reportText({ code: "open.state-unavailable", params: {} })).toBe(
      "The saved state of this video could not be used. Its position and subtitles are not restored and will not be saved.",
    );
  });

  it("says that playback failed and what may be wrong with the file", () => {
    expect(reportText({ code: "play.failed", params: {} })).toBe(
      "Playback of this video failed. Its file may be damaged or no longer readable.",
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

  it("says no more about an unexpected error than that there was one", () => {
    expect(reportText({ code: "app.unexpected-error", params: {} })).toBe(
      "Something went wrong.",
    );
  });
});
