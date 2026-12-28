// A real HTTP server on this machine that stands in for the static host in the
// tests of the check of a deploy, with the made-up build that it serves.
import { mkdtempSync, rmSync } from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { headersFor, type HeaderRule } from "../../scripts/headers.ts";
import { writeTree } from "./fixture-tree.ts";

/** The files of the made-up build, each with bytes of its own. */
export const BUILD = {
  "index.html": "<!doctype html><title>app</title>\n",
  "sw.js": "self.onmessage = () => {};\n",
  "assets/index-a1.js": "console.log('app');\n",
  "assets/sqlite3-b2.wasm": "\0asm\x01\0\0\0",
  _headers: "/*\n  X-Frame-Options: DENY\n",
};

/** The header rules that a correct host serves the build with. */
export const RULES: HeaderRule[] = [
  {
    path: "/*",
    headers: { "Content-Security-Policy": "default-src 'self'" },
  },
  { path: "/", headers: { "Cache-Control": "no-cache" } },
  { path: "/sw.js", headers: { "Cache-Control": "no-cache" } },
  { path: "/*.wasm", headers: { "Content-Type": "application/wasm" } },
];

/** How the host answers one request; a test replaces the answer of a path. */
export type Answer = (
  request: IncomingMessage,
  response: ServerResponse,
) => void;

/** Sends what a correct host sends, with `change` applied on top. */
export function answer(
  path: string,
  body: string,
  change: {
    status?: number;
    headers?: Record<string, string | undefined>;
  } = {},
): Answer {
  return (_request, response) => {
    const headers = { ...headersFor(RULES, path), ...change.headers };
    for (const [name, value] of Object.entries(headers)) {
      if (value !== undefined) response.setHeader(name, value);
    }
    response.writeHead(change.status ?? 200);
    response.end(body);
  };
}

/** A running host and the build it serves, written to disk. */
export interface TestHost {
  /** The folder that holds the build. */
  directory: string;
  origin: string;
  /** The answers by path. */
  answers: Map<string, Answer>;
  /** What the host answers for a path it has no answer for. */
  fallback: Answer;
  /** Makes the host correct again. */
  reset(): void;
  /** Stops the server and removes the build. */
  close(): void;
}

/** Starts a host that answers nothing until the first `reset`. */
export async function startHost(): Promise<TestHost> {
  const directory = mkdtempSync(join(tmpdir(), "quinoa-check-origin-"));
  writeTree(directory, BUILD);
  const answers = new Map<string, Answer>();
  const server = createServer((request, response) => {
    (answers.get(request.url ?? "") ?? host.fallback)(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const missing = answer("", "not found", { status: 404 });
  const host: TestHost = {
    directory,
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    answers,
    fallback: missing,
    reset() {
      answers.clear();
      for (const [file, body] of Object.entries(BUILD)) {
        if (file !== "_headers") {
          answers.set(`/${file}`, answer(`/${file}`, body));
        }
      }
      answers.set("/", answer("/", BUILD["index.html"]));
      host.fallback = missing;
    },
    close() {
      server.closeAllConnections();
      server.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
  return host;
}
