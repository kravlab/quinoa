// The committed video fixtures (QA-24). They are read as files only, so that
// the suite needs no ffmpeg.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { oldVideoFixtureNames } from "../../scripts/old-video-fixtures.ts";
import { videoFixtureNames } from "../../scripts/video-fixtures.ts";
import { root } from "./fixture-tree.ts";

/** Where the generator puts the fixtures that are committed. */
const directory = join(root, "tests/fixtures/video");

/** Where the clips of the old formats are, apart from the others. */
const oldDirectory = join(directory, "old");

describe("video fixtures of the repository", () => {
  it("are exactly the files the generator script lists", () => {
    expect(readdirSync(directory).sort()).toEqual(
      [...videoFixtureNames, "old"].sort(),
    );
  });

  it("hold exactly the clips of old formats that the script lists", () => {
    expect(readdirSync(oldDirectory).sort()).toEqual(
      [...oldVideoFixtureNames].sort(),
    );
  });

  it("cuts the truncated file off the end of the H.264 one", () => {
    const whole = readFileSync(join(directory, "h264-aac.mp4"));
    const truncated = readFileSync(join(directory, "truncated.mp4"));

    expect(truncated.length).toBeGreaterThan(0);
    expect(truncated.length).toBeLessThan(whole.length);
    expect(truncated.equals(whole.subarray(0, truncated.length))).toBe(true);
  });

  it("are each small enough to commit", () => {
    const tooLarge = videoFixtureNames.filter(
      (name) => statSync(join(directory, name)).size > 100_000,
    );

    expect(tooLarge).toEqual([]);
  });

  // The PCM of DVD and Blu-ray is not compressed, so a clip of it is large.
  it("of old formats are each small enough to commit", () => {
    const tooLarge = oldVideoFixtureNames.filter(
      (name) => statSync(join(oldDirectory, name)).size > 600_000,
    );

    expect(tooLarge).toEqual([]);
  });
});
