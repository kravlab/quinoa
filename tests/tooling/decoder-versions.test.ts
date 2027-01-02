// The places that have to write a version of the decoder out themselves, held to what
// build.sh builds. decoder.test.ts holds the committed files to it.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  builtFiles,
  emscripten,
  ffmpeg,
  libavjs,
  source,
} from "./decoder-build.ts";
import { root } from "./fixture-tree.ts";

describe("the versions that build.sh builds", () => {
  // The imports of Vite's `?url` take literal names only.
  it("are in the names of the files that the app loads", () => {
    const text = readFileSync(
      join(root, "src/platform/worker/decoder-files.ts"),
      "utf8",
    );

    const imported = [
      ...text.matchAll(/from "\.\/conversion\/libav\/([^"?]+)\?url"/g),
    ].map(([, file]) => file);

    expect(imported).toEqual(builtFiles);
  });

  it("are the only ones that README.md of the source names", () => {
    const named = source("README.md").match(/\d+(\.\d+){2,}/g);

    expect([...new Set(named)].sort()).toEqual(
      [emscripten, ffmpeg, libavjs].sort(),
    );
  });
});
