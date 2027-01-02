import { describe, expect, it } from "vitest";
import { isVideoFile } from "./video-files.ts";

describe("isVideoFile", () => {
  // The extensions are spelled out as in OPEN-14, not read from the constant.
  it.each([
    "mp4",
    "m4v",
    "mov",
    "webm",
    "mkv",
    "ogv",
    "avi",
    "wmv",
    "flv",
    "ts",
    "m2ts",
    "mts",
    "mpg",
    "mpeg",
    "3gp",
    "vob",
    "asf",
    "divx",
    "m2t",
  ])("takes a name ending with .%s for a video", (extension) => {
    expect(isVideoFile(`Episode 1.${extension}`)).toBe(true);
  });

  it("ignores the case of the extension", () => {
    expect(isVideoFile("Episode 1.MkV")).toBe(true);
  });

  it.each(["mp4", "notes-mp4", "Episode 1.mp4.srt", "Episode 1.mp4x", ""])(
    "takes %j for something else",
    (name) => {
      expect(isVideoFile(name)).toBe(false);
    },
  );
});
