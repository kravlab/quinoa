// The one header file of the repository: how it is matched, serialized and
// validated, and that it holds the values the specification asks for.
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  headersFor,
  parseHeaderRules,
  readHeaderRules,
  toHeadersFile,
  type HeaderRule,
} from "../../scripts/headers.ts";
import { root } from "./fixture-tree.ts";

describe("headersFor", () => {
  it("applies a wildcard rule to every path it matches", () => {
    const rules = [{ path: "/*.wasm", headers: { "X-Rule": "wasm" } }];

    expect(headersFor(rules, "/assets/sqlite.wasm")).toEqual({
      "X-Rule": "wasm",
    });
    expect(headersFor(rules, "/assets/sqlite.wasm.map")).toEqual({});
  });

  it("applies a rule without a wildcard to that path only", () => {
    const rules = [{ path: "/", headers: { "X-Rule": "root" } }];

    expect(headersFor(rules, "/")).toEqual({ "X-Rule": "root" });
    expect(headersFor(rules, "/app.js")).toEqual({});
  });

  it("collects the headers of every rule that matches, repeats as a list", () => {
    const rules: HeaderRule[] = [
      { path: "/*", headers: { "X-All": "a", "Cache-Control": "public" } },
      { path: "/index.html", headers: { "cache-control": "no-cache" } },
    ];

    // Header names ignore case, and HTTP joins a repeated field with a comma.
    expect(headersFor(rules, "/index.html")).toEqual({
      "X-All": "a",
      "Cache-Control": "public, no-cache",
    });
  });
});

describe("parseHeaderRules", () => {
  it("returns the rules of a well-formed file", () => {
    const rules = [{ path: "/*", headers: { "X-One": "1" } }];

    expect(parseHeaderRules(JSON.stringify(rules))).toEqual(rules);
  });

  it.each([
    ["no JSON", "[", "not valid JSON"],
    ["not a list", "{}", "must be a list of rules"],
    ["a rule that is no object", '["/*"]', "rule 1: must be an object"],
    [
      "an unknown key",
      '[{ "path": "/", "headers": { "A": "1" }, "header": {} }]',
      'rule 1: unknown key "header"',
    ],
    [
      "no path",
      '[{ "headers": { "A": "1" } }]',
      'rule 1: "path" must start with "/"',
    ],
    [
      "a relative path",
      '[{ "path": "a", "headers": { "A": "1" } }]',
      'rule 1: "path" must start with "/"',
    ],
    [
      "a space in a path",
      '[{ "path": "/a b", "headers": { "A": "1" } }]',
      'rule 1: "path" must hold no whitespace',
    ],
    [
      "two wildcards",
      '[{ "path": "/*/*", "headers": { "A": "1" } }]',
      'rule 1: "path" may hold one "*"',
    ],
    ["no headers", '[{ "path": "/" }]', 'rule 1: "headers" must name'],
    [
      "empty headers",
      '[{ "path": "/", "headers": {} }]',
      'rule 1: "headers" must name',
    ],
    [
      "a bad header name",
      '[{ "path": "/", "headers": { "A B": "1" } }]',
      'rule 1: "A B" is no header name',
    ],
    [
      "a value that is no string",
      '[{ "path": "/", "headers": { "A": 1 } }]',
      'rule 1: the value of "A"',
    ],
    [
      "a line break in a value",
      '[{ "path": "/", "headers": { "A": "1\\n/x" } }]',
      'rule 1: the value of "A"',
    ],
    [
      "a fault in a later rule",
      '[{ "path": "/", "headers": { "A": "1" } }, null]',
      "rule 2: must be an object",
    ],
  ])("rejects %s", (_name, text, message) => {
    expect(() => parseHeaderRules(text)).toThrow(message);
  });
});

describe("toHeadersFile", () => {
  it("writes each path with its headers indented below it", () => {
    const rules: HeaderRule[] = [
      { path: "/*", headers: { "X-One": "1", "X-Two": "a; b 'c'" } },
      { path: "/index.html", headers: { "Cache-Control": "no-cache" } },
    ];

    expect(toHeadersFile(rules)).toBe(
      "/*\n  X-One: 1\n  X-Two: a; b 'c'\n\n/index.html\n  Cache-Control: no-cache\n",
    );
  });
});

describe("headers.json of the repository", () => {
  // The decoder's modules are loaded as they were built, from a cache too.
  it("holds the headers of BUILD-4 and BUILD-5 and the type of modules", () => {
    expect(readHeaderRules(join(root, "headers.json"))).toEqual([
      {
        path: "/*",
        headers: {
          "Content-Security-Policy":
            "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; media-src 'self' blob:",
        },
      },
      { path: "/", headers: { "Cache-Control": "no-cache" } },
      { path: "/index.html", headers: { "Cache-Control": "no-cache" } },
      { path: "/sw.js", headers: { "Cache-Control": "no-cache" } },
      {
        path: "/manifest.webmanifest",
        headers: { "Cache-Control": "no-cache" },
      },
      { path: "/*.wasm", headers: { "Content-Type": "application/wasm" } },
      { path: "/*.mjs", headers: { "Content-Type": "text/javascript" } },
    ]);
  });
});
