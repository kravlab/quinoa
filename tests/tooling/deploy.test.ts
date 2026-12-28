// The deploy that CI runs (BUILD-22), with stand-ins for wrangler and the check.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import ts from "typescript";
import { beforeEach, describe, expect, it } from "vitest";

import type { CheckOptions } from "../../scripts/check-origin.ts";
import { runCli, type DeployContext } from "../../scripts/deploy.ts";
import { readHeaderRules } from "../../scripts/headers.ts";
import { root } from "./fixture-tree.ts";

const TOKENS = {
  QUINOA_CLOUDFLARE_API_TOKEN: "dummy-token",
  QUINOA_CLOUDFLARE_ACCOUNT_ID: "dummy-account",
};
const PREVIEW = { ...TOKENS, GITHUB_REF_NAME: "feat/example" };
const PRODUCTION = { ...TOKENS, QUINOA_DOMAIN: "app.example.com" };

const PREVIEW_URL = "https://feat-example-quinoa.example.workers.dev";

/** The lines wrangler writes about a preview, others of its kinds around it. */
const OUTPUT = [
  { type: "wrangler-session", version: 1 },
  { type: "preview", version: 1, preview_urls: [PREVIEW_URL] },
];

/** One start of a process, as the command asked for it. */
type Start = Parameters<DeployContext["start"]>;

/** What the command did to its surroundings, and what they answer. */
let starts: Start[];
let checks: CheckOptions[];
let output: object[];
let exitCode: number;
let differences: string[];

beforeEach(() => {
  starts = [];
  checks = [];
  output = OUTPUT;
  exitCode = 0;
  differences = [];
});

/** Runs the command with `env`, against the stand-ins. */
function run(args: string[], env: NodeJS.ProcessEnv) {
  const context: DeployContext = {
    root,
    env,
    async start(...call) {
      starts.push(call);
      const file = call[2].env?.WRANGLER_OUTPUT_FILE_PATH;
      const lines = output.map((line) => `${JSON.stringify(line)}\n`);
      // wrangler creates the file with its first line.
      if (file && lines.length > 0) writeFileSync(file, lines.join(""));
      return exitCode;
    },
    async check(options) {
      checks.push(options);
      return { files: 4, differences };
    },
  };
  return runCli(args, context);
}

/** Runs `test` with a summary file that already holds a line of another step. */
async function withSummary(test: (file: string) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), "quinoa-summary-"));
  try {
    const file = join(directory, "summary.md");
    writeFileSync(file, "before\n");
    await test(file);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("runCli", () => {
  it("names every missing variable of a preview in one line", async () => {
    await expect(
      run(["preview"], { QUINOA_CLOUDFLARE_API_TOKEN: "" }),
    ).resolves.toEqual({
      code: 1,
      lines: [
        "missing variables: QUINOA_CLOUDFLARE_API_TOKEN, QUINOA_CLOUDFLARE_ACCOUNT_ID, GITHUB_REF_NAME (see docs/release-checklist.md)",
      ],
    });
  });

  it("starts wrangler for the branch, with Node and without a shell", async () => {
    await run(["preview"], PREVIEW);
    expect(starts).toEqual([
      [
        process.execPath,
        [
          join(root, "node_modules/wrangler/bin/wrangler.js"),
          "preview",
          "--name",
          "feat/example",
        ],
        {
          cwd: root,
          stdio: "inherit",
          env: {
            ...PREVIEW,
            // The names that wrangler itself reads.
            CLOUDFLARE_API_TOKEN: "dummy-token",
            CLOUDFLARE_ACCOUNT_ID: "dummy-account",
            WRANGLER_OUTPUT_FILE_PATH: expect.any(String),
          },
        },
      ],
    ]);
  });

  it("checks the Preview URL that wrangler reports against dist/", async () => {
    await expect(run(["preview"], PREVIEW)).resolves.toEqual({
      code: 0,
      lines: [`${PREVIEW_URL}: 4 files checked, all as built`],
    });
    expect(checks).toEqual([
      {
        origin: PREVIEW_URL,
        directory: join(root, "dist"),
        rules: readHeaderRules(join(root, "headers.json")),
        waitMs: 300_000,
        pauseMs: 5_000,
      },
    ]);
  });

  it("removes the file that wrangler wrote", async () => {
    await run(["preview"], PREVIEW);
    const file = starts[0]?.[2].env?.WRANGLER_OUTPUT_FILE_PATH as string;
    expect(existsSync(dirname(file))).toBe(false);
  });

  it.each<[string, object[]]>([
    ["nothing at all", []],
    ["no line about the preview", [{ type: "command-failed" }]],
    ["no address in it", [{ type: "preview", preview_urls: [] }]],
  ])("fails when wrangler wrote %s", async (_title, lines) => {
    output = lines;
    await expect(run(["preview"], PREVIEW)).resolves.toEqual({
      code: 1,
      lines: ["wrangler reported no Preview URL"],
    });
    expect(checks).toEqual([]);
  });

  it("exits as wrangler did when it fails, and checks nothing", async () => {
    exitCode = 7;
    await expect(run(["preview"], PREVIEW)).resolves.toEqual({
      code: 7,
      lines: ["wrangler preview failed with exit code 7"],
    });
    expect(checks).toEqual([]);
  });

  it("fails with one line for each difference of the site", async () => {
    differences = ["/sw.js: status 404, expected 200", "/: a second one"];
    await expect(run(["preview"], PREVIEW)).resolves.toEqual({
      code: 1,
      lines: differences,
    });
  });

  it("waits as long as --wait says", async () => {
    await run(["preview", "--wait", "7"], PREVIEW);
    expect(checks).toMatchObject([{ waitMs: 7_000 }]);
  });

  it.each<[string, string[]]>([
    ["no target", []],
    ["another target", ["staging"]],
    ["a second target", ["preview", "production"]],
    ["a wait that is no number", ["preview", "--wait", "soon"]],
    ["an unknown option", ["preview", "--wiat", "7"]],
  ])("starts nothing for %s", async (_title, args) => {
    await expect(run(args, PREVIEW)).resolves.toEqual({
      code: 1,
      lines: [expect.stringMatching(/^usage: |--wiat/)],
    });
    expect(starts).toEqual([]);
  });

  it("appends a link to the preview to the summary of the job", async () => {
    await withSummary(async (summary) => {
      await run(["preview"], { ...PREVIEW, GITHUB_STEP_SUMMARY: summary });
      expect(readFileSync(summary, "utf8")).toBe(
        `before\nPreview: [${PREVIEW_URL}](${PREVIEW_URL})\n`,
      );
    });
  });

  it("leaves the summary alone when the site differs", async () => {
    differences = ["/: status 404, expected 200"];
    await withSummary(async (summary) => {
      await run(["preview"], { ...PREVIEW, GITHUB_STEP_SUMMARY: summary });
      expect(readFileSync(summary, "utf8")).toBe("before\n");
    });
  });

  it("names every missing variable of production in one line", async () => {
    await expect(run(["production"], {})).resolves.toEqual({
      code: 1,
      lines: [
        "missing variables: QUINOA_CLOUDFLARE_API_TOKEN, QUINOA_CLOUDFLARE_ACCOUNT_ID, QUINOA_DOMAIN (see docs/release-checklist.md)",
      ],
    });
  });

  it("deploys production to the domain and checks it", async () => {
    await expect(run(["production"], PRODUCTION)).resolves.toEqual({
      code: 0,
      lines: ["production: 4 files checked, all as built"],
    });
    expect(starts.map(([, args]) => args.slice(1))).toEqual([
      ["deploy", "--domain", "app.example.com"],
    ]);
    expect(checks).toMatchObject([{ origin: "https://app.example.com" }]);
  });

  it("keeps the domain out of the summary", async () => {
    await withSummary(async (summary) => {
      const env = { ...PRODUCTION, GITHUB_STEP_SUMMARY: summary };
      await run(["production"], env);
      expect(readFileSync(summary, "utf8")).toBe(
        "before\nProduction: deployed and checked\n",
      );
    });
  });

  it("allows an apex name", async () => {
    const env = { ...PRODUCTION, QUINOA_DOMAIN: "example.com" };
    await expect(run(["production"], env)).resolves.toMatchObject({ code: 0 });
  });

  it.each([
    "https://app.example.com",
    "app.example.com/",
    "app.example.com:443",
    "app.example.com.",
    "user@app.example.com",
    "app.example.com other.example.com",
    "--dry-run",
    "-app.example.com",
    "localhost",
    "192.0.2.1",
    "quinoa.example.workers.dev",
    "quinoa.pages.dev",
    "Workers.DEV",
  ])("refuses %s as the domain, without printing it", async (domain) => {
    const env = { ...PRODUCTION, QUINOA_DOMAIN: domain };
    await expect(run(["production"], env)).resolves.toEqual({
      code: 1,
      lines: [
        "QUINOA_DOMAIN must be a bare host name on a domain of the project, not of a hosting provider (see docs/release-checklist.md)",
      ],
    });
    expect(starts).toEqual([]);
  });
});

describe("the command", () => {
  it("prints why it failed and exits with the code", () => {
    const script = join(root, "scripts/deploy.ts");
    const args = [script, "preview"];
    const options = { env: {}, encoding: "utf8" } as const;
    const { status, stderr } = spawnSync(process.execPath, args, options);
    expect(stderr).toContain("missing variables: QUINOA_CLOUDFLARE_API_TOKEN");
    expect(status).toBe(1);
  });
});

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
