// Lint rules of the gate: syntactic only, no type information (QA-7).
import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import svelte from "eslint-plugin-svelte";
import { defineConfig } from "eslint/config";
import globals from "globals";
import ts from "typescript-eslint";

export default defineConfig(
  // Not application code: vendored skills, notes and generated output.
  {
    ignores: [
      ".agents/",
      ".claude/",
      ".scratch/",
      "docs/",
      "dist/",
      "coverage/",
      "playwright-report/",
      "test-results/",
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
          selector:
            "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: "Read the time through Clock.now().",
        },
        {
          selector:
            "CallExpression[callee.object.object.name='globalThis'][callee.object.property.name='Date'][callee.property.name='now']",
          message: "Read the time through Clock.now().",
        },
        {
          // new Date(ms) formats a known time and stays allowed.
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "Read the time through Clock.now().",
        },
        {
          // Without new, Date ignores its arguments and returns the time now.
          selector: "CallExpression[callee.name='Date']",
          message: "Read the time through Clock.now().",
        },
        {
          selector:
            "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: "Take identifiers from IdGenerator.",
        },
      ],
    },
  },
  // The layer boundaries of .dependency-cruiser.js once more, for components:
  // it reads them compiled, without their type-only imports (ARCH-6).
  {
    files: ["src/ui/shared/**/*.svelte"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^\\.\\.?/(.*/)?(platform|app)/",
              message: "The UI reaches platform only through core.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/ui/desktop/**/*.svelte"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^\\.\\.?/(.*/)?(platform|app|mobile)/",
              message: "The desktop UI uses only core and ui/shared.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/ui/mobile/**/*.svelte"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^\\.\\.?/(.*/)?(platform|app|desktop)/",
              message: "The mobile UI uses only core and ui/shared.",
            },
          ],
        },
      ],
    },
  },
  // Last, so that no rule argues with the formatter.
  prettier,
);
