// The one header file of the repository (BUILD-21): the rules the static host
// and the end-to-end test server both take their headers from.
import { readFileSync } from "node:fs";

/** The headers of the paths that `path` matches. */
export interface HeaderRule {
  path: string;
  headers: Record<string, string>;
}

/** A field name as HTTP defines it, so that no server rejects it later. */
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** Printable ASCII: a line break would start a new line of `_headers`. */
const HEADER_VALUE = /^[\x20-\x7e]+$/;

/** Narrows parsed JSON to an object with keys, which an array is not. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validates one rule; `at` tells the author which one to fix. */
function parseRule(rule: unknown, at: string): HeaderRule {
  /** One place puts `at` in front, so that no message can omit the rule. */
  const fail = (reason: string): never => {
    throw new Error(`${at}: ${reason}`);
  };
  if (!isRecord(rule)) return fail("must be an object");
  const { path, headers, ...rest } = rule;
  // A misspelt key would otherwise drop its headers without a word.
  const [unknown] = Object.keys(rest);
  if (unknown !== undefined) return fail(`unknown key "${unknown}"`);
  if (typeof path !== "string" || !path.startsWith("/")) {
    return fail(`"path" must start with "/"`);
  }
  if (/\s/.test(path)) return fail(`"path" must hold no whitespace`);
  if (path.split("*").length > 2) return fail(`"path" may hold one "*"`);
  if (!isRecord(headers) || Object.keys(headers).length === 0) {
    return fail(`"headers" must name at least one header`);
  }
  const entries = Object.entries(headers).map(([name, value]) => {
    if (!HEADER_NAME.test(name)) return fail(`"${name}" is no header name`);
    if (typeof value !== "string" || !HEADER_VALUE.test(value)) {
      return fail(`the value of "${name}" must be a line of printable ASCII`);
    }
    return [name, value] as const;
  });
  return { path, headers: Object.fromEntries(entries) };
}

/** The rules in the text of a header file; throws on the first malformed one. */
export function parseHeaderRules(text: string): HeaderRule[] {
  let rules: unknown;
  try {
    rules = JSON.parse(text);
  } catch (cause) {
    throw new Error("not valid JSON", { cause });
  }
  if (!Array.isArray(rules)) throw new Error("must be a list of rules");
  return rules.map((rule, index) => parseRule(rule, `rule ${index + 1}`));
}

/** The rules of a header file, with its name in the error of a malformed one. */
export function readHeaderRules(file: string): HeaderRule[] {
  const text = readFileSync(file, "utf8");
  try {
    return parseHeaderRules(text);
  } catch (error) {
    throw new Error(`${file}: ${(error as Error).message}`, { cause: error });
  }
}

/** Whether `pattern`, which holds at most one `*`, covers `path`. */
function matches(pattern: string, path: string): boolean {
  const [head = "", tail] = pattern.split("*");
  if (tail === undefined) return path === pattern;
  // The length keeps the two ends from sharing characters of a short path.
  return (
    path.length >= head.length + tail.length &&
    path.startsWith(head) &&
    path.endsWith(tail)
  );
}

/**
 * The headers a response for `path` gets: every matching rule applies. A header
 * that two of them set keeps both values as one comma-separated field, so that
 * a clash shows in the response instead of one rule silently winning.
 */
export function headersFor(
  rules: HeaderRule[],
  path: string,
): Record<string, string> {
  const fields = new Map<string, { name: string; value: string }>();
  for (const rule of rules.filter((rule) => matches(rule.path, path))) {
    for (const [name, value] of Object.entries(rule.headers)) {
      // HTTP header names ignore case.
      const field = fields.get(name.toLowerCase());
      if (field) field.value += `, ${value}`;
      else fields.set(name.toLowerCase(), { name, value });
    }
  }
  return Object.fromEntries(
    [...fields.values()].map(({ name, value }) => [name, value]),
  );
}

/**
 * The rules as the `_headers` file of a static host: Cloudflare Pages and
 * Netlify both read a path line followed by its indented header lines.
 */
export function toHeadersFile(rules: HeaderRule[]): string {
  const blocks = rules.map(({ path, headers }) => {
    const lines = Object.entries(headers).map(
      ([name, value]) => `  ${name}: ${value}\n`,
    );
    return `${path}\n${lines.join("")}`;
  });
  return blocks.join("\n");
}
