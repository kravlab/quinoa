// Publishes the build of dist/, the one that passed the gate, to Cloudflare
// Workers as static assets (BUILD-22).
import { spawn, type SpawnOptions } from "node:child_process";
import { once } from "node:events";
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  checkOrigin,
  type CheckOptions,
  type CheckResult,
} from "./check-origin.ts";
import {
  CHECK_PAUSE_MS,
  parseWaitArgs,
  report,
  type CliResult,
} from "./cli.ts";
import { readHeaderRules } from "./headers.ts";

/** What a run takes from its surroundings, so that tests can stand in for it. */
export interface DeployContext {
  /** The repository root. */
  root: string;
  env: NodeJS.ProcessEnv;
  /** Runs a process to its end and resolves with its exit code. */
  start(
    command: string,
    args: string[],
    options: SpawnOptions,
  ): Promise<number>;
  /** The check of a published address. */
  check(options: CheckOptions): Promise<CheckResult>;
}

/** A failed run of wrangler, whose exit code becomes that of the command. */
class WranglerError extends Error {
  code: number;

  /** The failure of the wrangler `command` that exited with `code`. */
  constructor(command: string, code: number) {
    super(`wrangler ${command} failed with exit code ${code}`);
    this.code = code;
  }
}

/**
 * Runs the wrangler of the repository with `args`; throws when it fails. It gets the
 * keys under the names that it reads itself, which lack the prefix of the project.
 */
async function wrangler(
  { root, env, start }: DeployContext,
  args: [command: string, ...options: string[]],
): Promise<void> {
  const bin = join(root, "node_modules/wrangler/bin/wrangler.js");
  const options: SpawnOptions = {
    cwd: root,
    stdio: "inherit",
    env: {
      ...env,
      CLOUDFLARE_API_TOKEN: env.QUINOA_CLOUDFLARE_API_TOKEN,
      CLOUDFLARE_ACCOUNT_ID: env.QUINOA_CLOUDFLARE_ACCOUNT_ID,
    },
  };
  // With Node itself and no shell, so that no branch name is read as code.
  const code = await start(process.execPath, [bin, ...args], options);
  if (code !== 0) throw new WranglerError(args[0], code);
}

/**
 * The first Preview URL among the lines that wrangler wrote to `file`, one JSON
 * object each, of several types.
 */
function previewUrl(file: string): string {
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const entry = text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .find((entry) => entry.type === "preview");
  const url = entry?.preview_urls?.[0];
  if (!url) throw new Error("wrangler reported no Preview URL");
  return url;
}

/** Publishes a preview of the branch and resolves with its address. */
async function preview(context: DeployContext): Promise<string> {
  const temporary = mkdtempSync(join(tmpdir(), "quinoa-deploy-"));
  try {
    const output = join(temporary, "wrangler.ndjson");
    const env = { ...context.env, WRANGLER_OUTPUT_FILE_PATH: output };
    // Without --name wrangler prefers GITHUB_HEAD_REF. The API makes the slug.
    const branch = context.env.GITHUB_REF_NAME as string;
    await wrangler({ ...context, env }, ["preview", "--name", branch]);
    return previewUrl(output);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

/**
 * Three or more DNS labels and nothing else: no scheme, path or port. The last
 * one holds a letter, which an IP address lacks. Two labels are an apex name,
 * and the app goes on a subdomain. Labels are only counted: telling where a
 * domain begins takes the public suffix list, so an apex name under a suffix of
 * two labels, such as example.co.uk, passes too.
 */
const HOST_NAME =
  /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.){2,}[a-z0-9-]*[a-z][a-z0-9-]*$/i;

/** The domains under which the host gives subdomains away. */
const PROVIDER_DOMAIN = /(^|\.)(workers|pages)\.dev$/i;

/**
 * Publishes production and resolves with its address, the domain that the Worker
 * already has.
 */
async function production(context: DeployContext): Promise<string> {
  const domain = context.env.QUINOA_DOMAIN as string;
  // The app's data belongs to its origin, which must stay the project's (BUILD-2).
  if (!HOST_NAME.test(domain) || PROVIDER_DOMAIN.test(domain)) {
    throw new Error(
      "QUINOA_DOMAIN must be the bare name of a subdomain of the project's domain, not of a hosting provider's (see docs/release-checklist.md)",
    );
  }
  // The domain is attached to the Worker by hand, once. Passing it here would take
  // a token for more than this one Worker.
  await wrangler(context, ["deploy"]);
  return `https://${domain}`;
}

/** What one place that a build is published to needs and says. */
interface Destination {
  /** Its own variable, besides those of the account. */
  variable: string;
  publish(context: DeployContext): Promise<string>;
  /** How the command calls the published site in its last line. */
  label(origin: string): string;
  /** The line for the summary of the CI job. */
  summary(origin: string): string;
}

const DESTINATIONS: Record<string, Destination> = {
  preview: {
    variable: "GITHUB_REF_NAME",
    publish: preview,
    label: (origin) => origin,
    summary: (origin) => `Preview: [${origin}](${origin})`,
  },
  production: {
    variable: "QUINOA_DOMAIN",
    publish: production,
    // The domain stays out of the log and the summary.
    label: () => "production",
    summary: () => "Production: deployed and checked",
  },
};

const USAGE = "usage: deploy.ts preview|production [--wait <seconds>]";

/** The command `deploy preview|production [--wait <seconds>]`. */
export async function runCli(
  args: string[],
  context: DeployContext,
): Promise<CliResult> {
  const { root, env, check } = context;
  try {
    // Longer than check-origin's: a new address waits for its certificate.
    const { positionals, waitMs } = parseWaitArgs(args, 300);
    const [name = "", ...rest] = positionals;
    const destination = DESTINATIONS[name];
    if (destination === undefined || rest.length > 0 || waitMs === undefined) {
      return { code: 1, lines: [USAGE] };
    }
    const required = [
      "QUINOA_CLOUDFLARE_API_TOKEN",
      "QUINOA_CLOUDFLARE_ACCOUNT_ID",
      destination.variable,
    ];
    const missing = required.filter((name) => !env[name]);
    if (missing.length > 0) {
      const line = `missing variables: ${missing.join(", ")} (see docs/release-checklist.md)`;
      return { code: 1, lines: [line] };
    }
    const origin = await destination.publish(context);
    const { files, differences } = await check({
      origin,
      directory: join(root, "dist"),
      rules: readHeaderRules(join(root, "headers.json")),
      waitMs,
      pauseMs: CHECK_PAUSE_MS,
    });
    if (differences.length > 0) return { code: 1, lines: differences };
    if (env.GITHUB_STEP_SUMMARY) {
      appendFileSync(
        env.GITHUB_STEP_SUMMARY,
        `${destination.summary(origin)}\n`,
      );
    }
    const line = `${destination.label(origin)}: ${files} files checked, all as built`;
    return { code: 0, lines: [line] };
  } catch (error) {
    const code = error instanceof WranglerError ? error.code : 1;
    return { code, lines: [(error as Error).message] };
  }
}

/** Runs a process to its end; rejects when it cannot start. */
async function start(
  command: string,
  args: string[],
  options: SpawnOptions,
): Promise<number> {
  const [code] = await once(spawn(command, args, options), "close");
  // A signal that ended the process leaves no code, and is no success.
  return code ?? 1;
}

if (import.meta.main) {
  const result = await runCli(process.argv.slice(2), {
    root: fileURLToPath(new URL("../", import.meta.url)),
    env: process.env,
    start,
    check: checkOrigin,
  });
  report(result);
}
