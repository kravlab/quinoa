// Lint rules of the gate: syntactic only, no type information (QA-7).
import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import svelte from "eslint-plugin-svelte";
import { defineConfig } from "eslint/config";
import globals from "globals";
import ts from "typescript-eslint";

/**
 * Selector part: the key at `path` is `name`, written plain or in brackets.
 * @param {string} path
 * @param {string} name
 */
const isNamed = (path, name) =>
  `:matches([${path}.name='${name}'], [${path}.value='${name}'])`;

/**
 * Selector part: the node at `path` is the global `name`, bare or read through
 * globalThis, which would otherwise slip past the ban.
 * @param {string} path
 * @param {string} name
 */
const isGlobal = (path, name) =>
  `:matches([${path}.name='${name}'], [${path}.object.name='globalThis']${isNamed(`${path}.property`, name)})`;

const USE_CLOCK = "Read the time through Clock.now().";

/**
 * The boundary of the components in one UI directory: no relative import of
 * `layers`, whether it names a file in a layer or the layer's directory index.
 * @param {string} ui
 * @param {string[]} layers
 * @param {string} message
 * @returns {import("eslint").Linter.Config}
 */
const uiBoundary = (ui, layers, message) => ({
  files: [`src/ui/${ui}/**/*.svelte`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          { regex: `^\\.\\.?/(.*/)?(${layers.join("|")})(/|$)`, message },
        ],
      },
    ],
  },
});

export default defineConfig(
  // Not application code: vendored skills, notes and generated output.
  {
    ignores: [
      ".agents/",
      ".claude/",
      ".scratch/",
      "docs/",
      "dist/",
      ".benchmarks/",
      ".wrangler/",
      "coverage/",
      "playwright-report/",
      "test-results/",
      // The decoder and its source, as public/decoder-source/build.sh leaves them.
      "public/decoder-source/",
      "src/platform/worker/conversion/libav/*.mjs",
      // Transport streams are called .ts too.
      "tests/fixtures/video/",
    ],
  },
  js.configs.recommended,
  ts.configs.recommended,
  svelte.configs.recommended,
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: {
      globals: globals.browser,
      // The Svelte parser hands script blocks to this one for TypeScript.
      parserOptions: { parser: ts.parser },
    },
  },
  // core gets time and randomness only through the Clock and IdGenerator seams,
  // so that its tests control both (ARCH-19, ARCH-22).
  {
    files: ["src/core/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `CallExpression${isGlobal("callee.object", "Date")}${isNamed("callee.property", "now")}`,
          message: USE_CLOCK,
        },
        {
          // new Date(ms) formats a known time and stays allowed.
          selector: `NewExpression${isGlobal("callee", "Date")}[arguments.length=0]`,
          message: USE_CLOCK,
        },
        {
          // Without new, Date ignores its arguments and returns the time now.
          selector: `CallExpression${isGlobal("callee", "Date")}`,
          message: USE_CLOCK,
        },
        {
          selector: `CallExpression${isGlobal("callee.object", "Math")}${isNamed("callee.property", "random")}`,
          message: "Take identifiers from IdGenerator.",
        },
      ],
    },
  },
  // The layer boundaries of .dependency-cruiser.js once more, for components:
  // it reads them compiled, without their type-only imports (ARCH-6).
  uiBoundary(
    "shared",
    ["platform", "app", "desktop", "mobile"],
    "What both UIs share uses only core.",
  ),
  uiBoundary(
    "desktop",
    ["platform", "app", "mobile"],
    "The desktop UI uses only core and ui/shared.",
  ),
  uiBoundary(
    "mobile",
    ["platform", "app", "desktop"],
    "The mobile UI uses only core and ui/shared.",
  ),
  // Last, so that no rule argues with the formatter.
  prettier,
);
