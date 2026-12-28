// The check CI runs against the published address after a deploy, against a real
// HTTP server on this machine that stands in for the host (BUILD-2 to BUILD-5,
// BUILD-22).
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { checkOrigin, runCli } from "../../scripts/check-origin.ts";
import {
  answer,
  BUILD,
  RULES,
  startHost,
  type Answer,
  type TestHost,
} from "./check-origin-host.ts";

/** Sends the client on to `location`. */
function redirect(location: string): Answer {
  return (_request, response) => {
    response.writeHead(307, { location }).end();
  };
}

let site: TestHost;
let directory: string;
let origin: string;
/** The answers of the host, by path; a test replaces one. */
let host: Map<string, Answer>;

beforeAll(async () => {
  site = await startHost();
  ({ directory, origin, answers: host } = site);
});

afterAll(() => site.close());

beforeEach(() => site.reset());

/** Serves the file of `path`, a key of the build, with `headers` changed. */
function serve(path: string, headers: Record<string, string | undefined>) {
  const file = path === "/" ? "index.html" : path.slice(1);
  const body = BUILD[file as keyof typeof BUILD];
  host.set(path, answer(path, body, { headers }));
}

/** One attempt against the local host, with no waiting. */
function check(options: Partial<Parameters<typeof checkOrigin>[0]> = {}) {
  return checkOrigin({
    origin,
    directory,
    rules: RULES,
    waitMs: 0,
    pauseMs: 0,
    ...options,
  });
}

describe("checkOrigin", () => {
  it("passes a host that serves the build with its headers", async () => {
    await expect(check()).resolves.toEqual({ files: 4, differences: [] });
  });

  it.each<[string, () => void, string[]]>([
    [
      "a missing header",
      () => serve("/sw.js", { "Content-Security-Policy": undefined }),
      [
        "/sw.js: header Content-Security-Policy is missing, expected \"default-src 'self'\"",
      ],
    ],
    [
      "a changed header value",
      () => serve("/", { "Cache-Control": "max-age=600" }),
      ['/: header Cache-Control is "max-age=600", expected "no-cache"'],
    ],
    [
      "another media type",
      () => serve("/assets/sqlite3-b2.wasm", { "Content-Type": "text/plain" }),
      [
        '/assets/sqlite3-b2.wasm: header Content-Type is "text/plain", expected "application/wasm"',
      ],
    ],
    [
      "bytes that differ from the file of the build",
      () => host.set("/assets/index-a1.js", answer("/sw.js", "old();\n")),
      [
        "/assets/index-a1.js: the body differs from assets/index-a1.js of the build",
      ],
    ],
    [
      "a missing file answered with the page",
      () => host.set("/assets/index-a1.js", answer("/", BUILD["index.html"])),
      [
        "/assets/index-a1.js: the body differs from assets/index-a1.js of the build",
      ],
    ],
    [
      "a missing path answered with the page",
      () => (site.fallback = answer("/", BUILD["index.html"])),
      [
        "/assets/no-such-file.js: status 200, expected 404",
        "/_headers: status 200, expected 404",
      ],
    ],
    [
      "a served _headers",
      () => host.set("/_headers", answer("/_headers", BUILD._headers)),
      ["/_headers: status 200, expected 404"],
    ],
    [
      "a file of the build that the host does not have",
      () => host.delete("/assets/sqlite3-b2.wasm"),
      ["/assets/sqlite3-b2.wasm: status 404, expected 200"],
    ],
    [
      "a file of the build that the host redirects",
      () => host.set("/sw.js", redirect("/")),
      ["/sw.js: status 307, expected 200"],
    ],
    [
      "a stale page at /index.html",
      () => host.set("/index.html", answer("/index.html", "old\n")),
      ["/index.html: the body differs from index.html of the build"],
    ],
  ])("reports %s", async (_title, breakHost, expected) => {
    breakHost();
    await expect(check()).resolves.toEqual({ files: 4, differences: expected });
  });

  it("passes a host that redirects /index.html to /", async () => {
    host.set("/index.html", redirect("/"));
    await expect(check()).resolves.toEqual({ files: 4, differences: [] });
  });

  it("accepts a charset on a content type that names none", async () => {
    const type = "Application/WASM; charset=utf-8";
    serve("/assets/sqlite3-b2.wasm", { "Content-Type": type });
    await expect(check()).resolves.toMatchObject({ differences: [] });
  });

  // Cloudflare refuses a client without a standard User-Agent on workers.dev.
  it("names itself in the User-Agent of every request", async () => {
    const agents: (string | undefined)[] = [];
    /** Answers as `right` does, after noting the User-Agent of the request. */
    const record =
      (right: Answer): Answer =>
      (request, response) => {
        agents.push(request.headers["user-agent"]);
        right(request, response);
      };
    for (const [path, right] of host) host.set(path, record(right));
    site.fallback = record(site.fallback);
    await check();
    // Five paths of the build and the two that must be absent.
    expect(agents).toEqual(Array(7).fill("quinoa-check-origin"));
  });

  it("repeats the check until a late host is right", async () => {
    let requests = 0;
    const right = answer("/sw.js", BUILD["sw.js"]);
    host.set("/sw.js", (request, response) => {
      requests += 1;
      if (requests < 3) site.fallback(request, response);
      else right(request, response);
    });
    await expect(check({ waitMs: 10_000, pauseMs: 5 })).resolves.toMatchObject({
      differences: [],
    });
    expect(requests).toBe(3);
  });

  it("reports an unreachable host instead of failing", async () => {
    // A port that was free a moment ago and that nothing listens on now.
    const closed = createServer();
    await new Promise<void>((resolve) =>
      closed.listen(0, "127.0.0.1", resolve),
    );
    const { port } = closed.address() as AddressInfo;
    await new Promise((resolve) => closed.close(resolve));
    const { differences } = await check({
      origin: `http://127.0.0.1:${port}`,
    });
    expect(differences).toContainEqual(
      expect.stringMatching(/^\/: request failed: .*ECONNREFUSED/),
    );
  });

  it("reports a request that the host never answers", async () => {
    host.set("/sw.js", () => {});
    const { differences } = await check({ timeoutMs: 200 });
    expect(differences).toEqual([
      expect.stringMatching(/^\/sw\.js: request failed: .*timeout/),
    ]);
  }, 5_000);

  it("keeps no more requests open than it is allowed", async () => {
    let open = 0;
    let most = 0;
    for (const [path, right] of host) {
      host.set(path, (request, response) => {
        most = Math.max(most, (open += 1));
        // Held back, so that requests made together are open together.
        globalThis.setTimeout(() => {
          open -= 1;
          right(request, response);
        }, 20);
      });
    }
    await expect(check({ parallel: 2 })).resolves.toMatchObject({
      differences: [],
    });
    expect(most).toBe(2);
  });
});

describe("runCli", () => {
  /** Runs the command with `args` against the build of the test host. */
  const run = (...args: string[]) => runCli(args, { directory, rules: RULES });

  it("says how many files of a correct host it checked", async () => {
    await expect(run(origin, "--wait", "0")).resolves.toEqual({
      code: 0,
      lines: [`${origin}: 4 files checked, all as built`],
    });
  });

  it("fails with one line for each difference", async () => {
    host.delete("/sw.js");
    await expect(run(origin, "--wait", "0")).resolves.toEqual({
      code: 1,
      lines: ["/sw.js: status 404, expected 200"],
    });
  });

  it.each<[string, () => string[], RegExp]>([
    ["no address", () => [], /^usage: /],
    ["an unknown option", () => ["--wiat"], /--wiat/],
    ["a wait that is no number", () => [origin, "--wait", "soon"], /^usage: /],
    ["http for another machine", () => ["http://app.example.com"], /https$/],
    ["an address with a path", () => [`${origin}/app`], /without a path$/],
  ])("fails with one line for %s", async (_title, args, line) => {
    await expect(run(...args())).resolves.toEqual({
      code: 1,
      lines: [expect.stringMatching(line)],
    });
  });
});
