// The dependency-cruiser rules fail the gate on each forbidden import.
import { describe, expect, it } from "vitest";

import { cruiseFixture } from "./cruise-fixture.ts";

describe("core", () => {
  it("cannot import another layer", () => {
    const result = cruiseFixture({
      "src/core/a.ts":
        "import { b } from '../platform/b.ts';\nexport const a = b;\n",
      "src/platform/b.ts": "export const b = 1;\n",
    });

    expect(result).toEqual({ failed: true, rules: ["core-imports-no-layer"] });
  });
});

describe("core and svelte", () => {
  it.each(["svelte", "svelte/store"])("cannot import %s", (specifier) => {
    const result = cruiseFixture({
      "src/core/a.ts": `export * from '${specifier}';\n`,
    });

    expect(result).toEqual({ failed: true, rules: ["core-imports-no-svelte"] });
  });
});

describe("ui", () => {
  it.each(["shared", "desktop", "mobile"])(
    "ui/%s cannot import platform",
    (ui) => {
      const result = cruiseFixture({
        [`src/ui/${ui}/a.ts`]: "export * from '../../platform/b.ts';\n",
        "src/platform/b.ts": "export const b = 1;\n",
      });

      expect(result).toEqual({
        failed: true,
        rules: ["ui-imports-no-platform"],
      });
    },
  );
});

describe("platform", () => {
  it.each(["ui/shared", "app"])("cannot import %s", (layer) => {
    const result = cruiseFixture({
      "src/platform/a.ts": `export * from '../${layer}/b.ts';\n`,
      [`src/${layer}/b.ts`]: "export const b = 1;\n",
    });

    expect(result.failed).toBe(true);
    expect(result.rules).toContain("platform-imports-no-ui");
  });
});

describe("worker", () => {
  it.each(["platform/idb", "ui/shared"])("cannot import %s", (layer) => {
    const result = cruiseFixture({
      "src/platform/worker/a.ts": `export * from '../../${layer}/b.ts';\n`,
      [`src/${layer}/b.ts`]: "export const b = 1;\n",
    });

    expect(result.failed).toBe(true);
    expect(result.rules).toContain("worker-imports-no-ui-or-platform");
  });
});

describe("desktop and mobile", () => {
  it.each([
    ["desktop", "mobile"],
    ["mobile", "desktop"],
  ])("ui/%s cannot import ui/%s", (from, to) => {
    const result = cruiseFixture({
      [`src/ui/${from}/a.ts`]: `export * from '../${to}/b.ts';\n`,
      [`src/ui/${to}/b.ts`]: "export const b = 1;\n",
    });

    expect(result).toEqual({
      failed: true,
      rules: ["desktop-and-mobile-are-independent"],
    });
  });
});

describe("shared UI", () => {
  it.each(["desktop", "mobile"])("cannot import ui/%s", (to) => {
    const result = cruiseFixture({
      "src/ui/shared/a.ts": `export * from '../${to}/b.ts';\n`,
      [`src/ui/${to}/b.ts`]: "export const b = 1;\n",
    });

    expect(result).toEqual({
      failed: true,
      rules: ["shared-ui-imports-no-ui"],
    });
  });
});

describe("app", () => {
  it.each(["src/ui/shared", "src/ui/desktop"])(
    "cannot be imported from %s",
    (from) => {
      const depth = "../".repeat(from.split("/").length - 1);
      const result = cruiseFixture({
        [`${from}/a.ts`]: `export * from '${depth}app/b.ts';\n`,
        "src/app/b.ts": "export const b = 1;\n",
      });

      expect(result).toEqual({ failed: true, rules: ["nothing-imports-app"] });
    },
  );
});

describe("scripts", () => {
  it("cannot import application code", () => {
    const result = cruiseFixture({
      "scripts/generate.ts": "export * from '../src/core/b.ts';\n",
      "src/core/b.ts": "export const b = 1;\n",
    });

    expect(result).toEqual({
      failed: true,
      rules: ["scripts-import-no-app-code"],
    });
  });
});

describe("the benchmark page", () => {
  it("cannot import the UI", () => {
    const result = cruiseFixture({
      "benchmarks/page.ts": "export * from '../src/ui/shared/b.ts';\n",
      "src/ui/shared/b.ts": "export const b = 1;\n",
    });

    expect(result).toEqual({
      failed: true,
      rules: ["benchmarks-import-no-ui"],
    });
  });

  it("cannot import app", () => {
    const result = cruiseFixture({
      "benchmarks/page.ts": "export * from '../src/app/b.ts';\n",
      "src/app/b.ts": "export const b = 1;\n",
    });

    expect(result).toEqual({ failed: true, rules: ["nothing-imports-app"] });
  });
});

describe("cycles", () => {
  it("are rejected", () => {
    const result = cruiseFixture({
      "src/core/a.ts":
        "import { b } from './b.ts';\nexport const a = () => b;\n",
      "src/core/b.ts":
        "import { a } from './a.ts';\nexport const b = () => a;\n",
    });

    expect(result.failed).toBe(true);
    expect(result.rules).toContain("no-circular");
  });
});

describe("import forms", () => {
  it.each([
    [
      "a dynamic import()",
      "src/ui/shared/a.ts",
      "export const load = () => import('../../platform/b.ts');\n",
    ],
    [
      "a type-only import",
      "src/ui/shared/a.ts",
      "import type { B } from '../../platform/b.ts';\nexport type A = B;\n",
    ],
    [
      "an import in a .svelte file",
      "src/ui/desktop/A.svelte",
      "<script lang=\"ts\">\n  import { b } from '../../platform/b.ts';\n</script>\n\n{b}\n",
    ],
  ])("sees %s", (_form, path, source) => {
    const result = cruiseFixture({
      [path]: source,
      "src/platform/b.ts": "export const b = 1;\nexport type B = number;\n",
    });

    expect(result).toEqual({ failed: true, rules: ["ui-imports-no-platform"] });
  });
});

describe("allowed imports", () => {
  it("pass along the permitted directions", () => {
    const result = cruiseFixture({
      "src/core/a.ts": "export const a = 1;\n",
      "src/platform/b.ts": "export * from '../core/a.ts';\n",
      "src/platform/worker/w.ts":
        "export * from './x.ts';\nexport * from '../../core/a.ts';\n",
      "src/platform/worker/x.ts": "export const x = 1;\n",
      "src/ui/shared/s.ts":
        "export * from '../../core/a.ts';\nexport * from 'svelte';\n",
      "src/ui/desktop/d.ts": "export * from '../shared/s.ts';\n",
      "src/ui/mobile/m.ts": "export * from '../shared/s.ts';\n",
      "src/app/main.ts":
        "export * from '../platform/b.ts';\nexport const d = () => import('../ui/desktop/d.ts');\nexport * from './choose.ts';\n",
      "src/app/choose.ts": "export const choose = 1;\n",
      "benchmarks/page.ts":
        "export * from '../src/platform/b.ts';\nexport * from '../src/core/a.ts';\n",
      "scripts/c.ts": "export * from './lib.ts';\n",
      "scripts/lib.ts": "export * from 'node:fs';\n",
    });

    expect(result).toEqual({ failed: false, rules: [] });
  });
});
