// The plugin that raises the schema version of a build for the tests of the update
// (QA-12), through the real Vite build.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { build } from "vite";
import { afterEach, describe, expect, it } from "vitest";

import { emptyMigrationPlugin } from "../../scripts/vite-empty-migration-plugin.ts";
import { root } from "./fixture-tree.ts";
import {
  createViteFixture,
  viteConfig,
  type ViteFixture,
} from "./vite-fixture.ts";

let fixture: ViteFixture | undefined;

afterEach(() => {
  fixture?.remove();
});

/** Builds a project whose entry re-exports `files`, and gives the path of the result. */
async function buildWith(files: Record<string, string>): Promise<string> {
  fixture = createViteFixture({
    "index.html": "<!doctype html>\n",
    "entry.ts": Object.keys(files)
      .map((file) => `export * from "./${file}";\n`)
      .join(""),
    ...files,
  });
  await build({
    ...viteConfig(fixture.root, [emptyMigrationPlugin()]),
    build: {
      lib: { entry: "entry.ts", formats: ["es"], fileName: () => "built.mjs" },
    },
  });
  return join(fixture.root, "dist/built.mjs");
}

/** The schema module of a project with these migrations. */
const schema = (migrations: string) => ({
  "src/core/schema.ts": `type Migration = Record<string, (content: unknown) => unknown>;
export const MIGRATIONS: readonly Migration[] = ${migrations};
export const SCHEMA_VERSION = MIGRATIONS.length + 1;
`,
});

describe("emptyMigrationPlugin", () => {
  it("adds one migration, which changes nothing, to the schema of the app", async () => {
    const source = readFileSync(join(root, "src/core/schema.ts"), "utf8");
    const own = await import(
      pathToFileURL(join(root, "src/core/schema.ts")).href
    );

    const built = await import(
      await buildWith({ "src/core/schema.ts": source })
    );

    expect(built.SCHEMA_VERSION).toBe(own.SCHEMA_VERSION + 1);
    const content = { speed: 1.5 };
    for (const kind of ["appSettings", "videoStates", "dictionaryList"]) {
      expect(built.MIGRATIONS.at(-1)[kind](content)).toBe(content);
    }
  });

  it("adds it after the migrations that are there", async () => {
    const built = await import(
      await buildWith(schema("[{ appSettings: () => 'first' }]"))
    );

    expect(built.SCHEMA_VERSION).toBe(3);
    expect(built.MIGRATIONS[0].appSettings()).toBe("first");
    expect(built.MIGRATIONS[1].appSettings("second")).toBe("second");
  });

  it("fails the build when the schema has no list of migrations", async () => {
    await expect(
      buildWith({ "src/core/schema.ts": "export const OTHER = [];\n" }),
    ).rejects.toThrow(/src\/core\/schema\.ts has no constant MIGRATIONS/);
  });

  it("fails the build when the schema is not in it", async () => {
    await expect(
      buildWith({ "src/other.ts": "export const MIGRATIONS = [];\n" }),
    ).rejects.toThrow(/src\/core\/schema\.ts is not part of this build/);
  });
});
