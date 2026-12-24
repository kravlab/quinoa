// Which picked file becomes Track 1 with a video (OPEN-3, OPEN-15).
import { describe, expect, it } from "vitest";
import { FakePickedFile } from "../testing/fake-picked-file.ts";
import { findSameNameSubtitles } from "./same-name.ts";

/** The name of the file chosen for `video` among files of these names. */
const chosen = (video: string, ...names: string[]) =>
  findSameNameSubtitles(
    video,
    names.map((name) => new FakePickedFile(name)),
  )?.name ?? null;

describe("findSameNameSubtitles()", () => {
  it("gives the SRT file that has the base name of the video", () => {
    expect(chosen("film.mp4", "other.srt", "film.srt")).toBe("film.srt");
  });

  it.each(["film.SRT", "FILM.srt", "Film.Srt"])(
    "ignores case in %s (OPEN-15)",
    (name) => {
      expect(chosen("film.mp4", name)).toBe(name);
    },
  );

  it.each([
    { files: "another base name", names: ["films.srt", "film.en.srt"] },
    { files: "another extension", names: ["film.vtt", "film.txt", "film"] },
  ])("gives none among files of $files", ({ names }) => {
    expect(chosen("film.mp4", ...names)).toBeNull();
  });

  it("prefers the base name that is equal in case (OPEN-15)", () => {
    // "FILM.srt" comes first by code points and in the pick.
    expect(chosen("film.mp4", "FILM.srt", "film.srt")).toBe("film.srt");
  });

  it.each([
    { kind: "no base name is", names: ["fILM.srt", "Film.srt", "FILM.srt"] },
    { kind: "several base names are", names: ["film.srt", "film.SRT"] },
  ])("takes the first by code points when $kind equal in case", ({ names }) => {
    const first = names.at(-1);
    expect(chosen("film.mp4", ...names)).toBe(first);
    expect(chosen("film.mp4", ...names.toReversed())).toBe(first);
  });
});
