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

  it("says that playback failed and what may be wrong with the file", () => {
    expect(reportText({ code: "play.failed", params: {} })).toBe(
      "Playback of this video failed. Its file may be damaged or no longer readable.",
    );
  });

  it("says no more about an unexpected error than that there was one", () => {
    expect(reportText({ code: "app.unexpected-error", params: {} })).toBe(
      "Something went wrong.",
    );
  });
});
