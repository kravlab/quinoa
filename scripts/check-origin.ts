// Run after a deploy, to prove that the published address serves this very
// build (BUILD-22) with the headers the specification requires (BUILD-2 to
// BUILD-5). Run as `node scripts/check-origin.ts <origin> [--wait <seconds>]`.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { headersFor, readHeaderRules, type HeaderRule } from "./headers.ts";

/** What to check and how long to keep trying. */
export interface CheckOptions {
  /** The address of the deploy: https, or http on this machine. */
  origin: string;
  /** The build that was deployed. */
  directory: string;
  /** The rules of headers.json. */
  rules: HeaderRule[];
  /** For how long a failing check is repeated. */
  waitMs: number;
  /** The pause between two attempts. */
  pauseMs: number;
  /** The limit of one request, its body included. */
  timeoutMs?: number;
  /** How many requests may be open at once. */
  parallel?: number;
}

/** The outcome of the last attempt. */
export interface CheckResult {
  /** How many files of the build were compared. */
  files: number;
  differences: string[];
}

/** The files of the build, as paths relative to it with "/" between names. */
function buildFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)));
}

/**
 * Whether a response header holds the value of its rule. A host may add a
 * parameter such as charset to a content type whose rule names none.
 */
function carries(name: string, actual: string, expected: string): boolean {
  if (name.toLowerCase() !== "content-type" || expected.includes(";")) {
    return actual === expected;
  }
  const [mediaType = ""] = actual.split(";");
  return mediaType.trim().toLowerCase() === expected.toLowerCase();
}

/** The headers of the rules that a response does not carry with their value. */
function headerDifferences(
  response: Response,
  expected: Record<string, string>,
): string[] {
  return Object.entries(expected).flatMap(([name, value]) => {
    // Headers ignores the case of names.
    const actual = response.headers.get(name);
    if (actual !== null && carries(name, actual, value)) return [];
    const found = actual === null ? "missing" : `"${actual}"`;
    return [`header ${name} is ${found}, expected "${value}"`];
  });
}

/** One URL path of the host and the file of the build that it must serve. */
interface Target {
  path: string;
  file: string;
  /** Whether the host may answer with a redirect that ends at the file. */
  mayRedirect?: boolean;
}

/** A response of the host with its body read to the end. */
interface Answer {
  response: Response;
  body: Buffer;
}

/**
 * The name of the check on every request: a preview lives on workers.dev, where
 * Cloudflare always refuses a client without a standard User-Agent.
 */
const USER_AGENT = "quinoa-check-origin";

/** What `fetch` gives for `url`, or why it gave nothing. */
async function get(
  url: URL,
  { timeoutMs = 10_000 }: CheckOptions,
  redirect: "follow" | "manual" = "follow",
): Promise<Answer | string> {
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    // A cached answer would tell nothing about what the host serves now.
    const response = await fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": USER_AGENT },
      redirect,
      signal,
    });
    return { response, body: Buffer.from(await response.arrayBuffer()) };
  } catch (error) {
    // fetch says only "fetch failed"; its cause names what did.
    const { cause } = error as Error;
    const { message } = (cause ?? error) as Error;
    return `${url.pathname}: request failed: ${message}`;
  }
}

/** How the host's answer for one target differs from what the build requires. */
async function checkTarget(
  options: CheckOptions,
  { path, file, mayRedirect }: Target,
): Promise<string[]> {
  const { origin, directory, rules } = options;
  const url = new URL(path, origin);
  const redirect = mayRedirect ? "follow" : "manual";
  const answer = await get(url, options, redirect);
  if (typeof answer === "string") return [answer];
  const { response, body } = answer;
  // The headers and the bytes of an error page say nothing about the file.
  if (response.status !== 200) {
    return [`${path}: status ${response.status}, expected 200`];
  }
  // After a redirect the headers are those of where it led.
  const served = new URL(response.url).pathname;
  const differences = headerDifferences(response, headersFor(rules, served));
  if (!body.equals(readFileSync(join(directory, file)))) {
    differences.push(`the body differs from ${file} of the build`);
  }
  return differences.map((difference) => `${path}: ${difference}`);
}

/**
 * A host must not answer a missing file with the page: the app sees a missing
 * chunk as the failure it is only by its status (vite-headers-plugin.ts).
 */
async function checkAbsent(
  options: CheckOptions,
  path: string,
): Promise<string[]> {
  const answer = await get(new URL(path, options.origin), options);
  if (typeof answer === "string") return [answer];
  const { status } = answer.response;
  return status === 404 ? [] : [`${path}: status ${status}, expected 404`];
}

/** Runs `tasks`, at most `limit` at a time; the results keep their order. */
async function inParallel<T>(
  tasks: (() => Promise<T>)[],
  limit: number,
): Promise<T[]> {
  const results: T[] = [];
  // The workers share one iterator, so that each task is taken once.
  const queue = tasks.entries();
  const work = async () => {
    for (const [index, task] of queue) results[index] = await task();
  };
  await Promise.all(Array.from({ length: limit }, work));
  return results;
}

/** One look at every address that the check covers. */
async function checkOnce(options: CheckOptions): Promise<CheckResult> {
  const files = buildFiles(options.directory).filter((f) => f !== "_headers");
  const targets: Target[] = files.map((file) => ({
    path: file === "index.html" ? "/" : `/${file}`,
    file,
  }));
  // The page has a second address, which a host may redirect to "/".
  targets.push({
    path: "/index.html",
    file: "index.html",
    mayRedirect: true,
  });
  const checks = [
    ...targets.map((target) => () => checkTarget(options, target)),
    () => checkAbsent(options, "/assets/no-such-file.js"),
    () => checkAbsent(options, "/_headers"),
  ];
  const differences = await inParallel(checks, options.parallel ?? 6);
  return { files: files.length, differences: differences.flat() };
}

/** The hosts whose traffic never leaves this machine. */
const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

/** Throws unless `origin` is an origin that the app may be served from. */
function requireOrigin(origin: string): void {
  const url = new URL(origin);
  if (url.protocol !== "https:" && !LOCAL_HOSTS.includes(url.hostname)) {
    throw new Error(`${origin}: the origin must be https`);
  }
  // Anything after the host: a path, a query, a fragment or a user name.
  if (url.href !== `${url.origin}/`) {
    throw new Error(`${origin}: give the origin only, without a path`);
  }
}

/**
 * Checks that `origin` serves the build of `directory` with the headers of
 * `rules`, again and again until it does or `waitMs` has run out: a deploy
 * takes a while to reach every server. Only the last differences are returned.
 */
export async function checkOrigin(options: CheckOptions): Promise<CheckResult> {
  requireOrigin(options.origin);
  const deadline = Date.now() + options.waitMs;
  for (;;) {
    const result = await checkOnce(options);
    const late = Date.now() + options.pauseMs >= deadline;
    if (result.differences.length === 0 || late) return result;
    await setTimeout(options.pauseMs);
  }
}

const USAGE = "usage: check-origin.ts <origin> [--wait <seconds>]";

/** What a run of the command prints and the code it exits with. */
export interface CliResult {
  code: number;
  lines: string[];
}

/**
 * The command `check-origin <origin> [--wait <seconds>]`, for the build in
 * `directory` and the header rules it must be served with.
 */
export async function runCli(
  args: string[],
  { directory, rules }: Pick<CheckOptions, "directory" | "rules">,
): Promise<CliResult> {
  try {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { wait: { type: "string", default: "120" } },
    });
    const [origin, ...rest] = positionals;
    const wait = Number(values.wait);
    if (origin === undefined || rest.length > 0 || !(wait >= 0)) {
      return { code: 1, lines: [USAGE] };
    }
    const { files, differences } = await checkOrigin({
      origin,
      directory,
      rules,
      waitMs: wait * 1000,
      pauseMs: 5_000,
    });
    if (differences.length > 0) return { code: 1, lines: differences };
    const line = `${origin}: ${files} files checked, all as built`;
    return { code: 0, lines: [line] };
  } catch (error) {
    // A wrong option, a refused address or a build that cannot be read.
    return { code: 1, lines: [(error as Error).message] };
  }
}

if (import.meta.main) {
  const root = new URL("../", import.meta.url);
  const { code, lines } = await runCli(process.argv.slice(2), {
    directory: fileURLToPath(new URL("dist/", root)),
    rules: readHeaderRules(fileURLToPath(new URL("headers.json", root))),
  });
  for (const line of lines) console[code === 0 ? "log" : "error"](line);
  process.exitCode = code;
}
