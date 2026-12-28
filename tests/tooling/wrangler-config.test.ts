// How the host serves the build and its previews.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { expect, it } from "vitest";

import { root } from "./fixture-tree.ts";

// BUILD-2, BUILD-22: the repository names no address, and only previews are on
// the domain of the provider.
it("wrangler.jsonc holds what the rules ask of the host", () => {
  const file = join(root, "wrangler.jsonc");
  const text = readFileSync(file, "utf8");
  expect(ts.parseConfigFileTextToJson(file, text).config).toEqual({
    $schema: expect.any(String),
    name: "quinoa",
    compatibility_date: expect.any(String),
    workers_dev: false,
    preview_urls: true,
    assets: { directory: "./dist", not_found_handling: "none" },
    previews: {},
    send_metrics: false,
  });
});
