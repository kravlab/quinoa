// The lint config keeps time and randomness out of core (ARCH-22).
import { resolve } from "node:path";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "../..") });

/** Lints `source` with the real config, as if it were the file at `path`. */
async function lint(path: string, source: string): Promise<string[]> {
  const results = await eslint.lintText(source, { filePath: path });
  return results.flatMap((result) =>
    result.messages.map((message) => message.ruleId ?? message.message),
  );
}

describe("core", () => {
  it("cannot read the time with Date.now()", async () => {
    expect(
      await lint("src/core/a.ts", "export const at = Date.now();\n"),
    ).toEqual(["no-restricted-syntax"]);
  });

  it("cannot read the time with new Date()", async () => {
    expect(
      await lint("src/core/a.ts", "export const at = new Date();\n"),
    ).toEqual(["no-restricted-syntax"]);
  });

  it("cannot read the time with Date() without new", async () => {
    expect(await lint("src/core/a.ts", "export const at = Date();\n")).toEqual([
      "no-restricted-syntax",
    ]);
  });

  it("cannot draw randomness from Math.random()", async () => {
    expect(
      await lint("src/core/a.ts", "export const n = Math.random();\n"),
    ).toEqual(["no-restricted-syntax"]);
  });

  it("cannot read the time with globalThis.Date.now()", async () => {
    expect(
      await lint("src/core/a.ts", "export const at = globalThis.Date.now();\n"),
    ).toEqual(["no-restricted-syntax"]);
  });

  it("may still build a Date from a known time", async () => {
    expect(
      await lint("src/core/a.ts", "export const at = new Date(0);\n"),
    ).toEqual([]);
  });
});

// dependency-cruiser compiles a component before it reads the imports, which
// erases the type-only ones, so the linter guards them (ARCH-6).
describe("a type-only import in a component", () => {
  /** A component that takes only a type from the module at `specifier`. */
  const component = (specifier: string) =>
    `<script lang="ts">\n  import type { B } from "${specifier}";\n  let { value }: { value: B } = $props();\n</script>\n\n{value}\n`;

  it.each([
    ["shared", "../../platform/b.ts"],
    ["desktop", "../../platform/b.ts"],
    ["mobile", "../../platform/b.ts"],
    ["desktop", "../../app/b.ts"],
    ["desktop", "../mobile/b.ts"],
    ["mobile", "../desktop/b.ts"],
  ])("of ui/%s cannot name %s", async (ui, specifier) => {
    expect(await lint(`src/ui/${ui}/A.svelte`, component(specifier))).toEqual([
      "no-restricted-imports",
    ]);
  });

  it.each([
    ["shared", "../../core/b.ts"],
    ["desktop", "../shared/b.ts"],
    ["mobile", "./b.ts"],
  ])("of ui/%s may name %s", async (ui, specifier) => {
    expect(await lint(`src/ui/${ui}/A.svelte`, component(specifier))).toEqual(
      [],
    );
  });
});

describe("outside core", () => {
  it.each(["src/platform/a.ts", "src/ui/shared/a.ts", "src/app/a.ts"])(
    "%s may read the time and draw randomness",
    async (path) => {
      const source =
        "export const all = [Date.now(), new Date(), Date(), Math.random(), globalThis.Date.now()];\n";

      expect(await lint(path, source)).toEqual([]);
    },
  );
});
