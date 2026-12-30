// The host of the app while a new version is released (QA-12): a server of its own
// for each test, which has build A until the test puts B in its place.
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

import { preview, type Plugin } from "vite";

import { headersPlugin } from "../../scripts/vite-headers-plugin.ts";
import { withWorkerReporter } from "./guard.ts";
import { newVersionDirectory } from "./new-version.ts";
import { test as base } from "./test.ts";

/** What a test tells the host of the app. */
export interface UpdateServer {
  readonly url: string;
  /** Replaces A by B, whose files are then the only ones there are. */
  release(): void;
  /**
   * Has the service worker of A take 2 s whenever Chrome starts it again, and then 1 s
   * for each answer from its cache, as on a busy machine. Call it before A is loaded.
   */
  slowDownRestarts(): void;
  /** Lets requests for `path` wait until the function that it gives is called. */
  hold(path: string): () => void;
}

/** Lets the requests wait that `holds` has a promise for, by their URL path. */
const holdingPlugin = (holds: Map<string, Promise<void>>): Plugin => ({
  name: "quinoa:holding",
  configurePreviewServer(server) {
    server.middlewares.use(async (request, _response, next) => {
      await holds.get((request.url ?? "/").split("?")[0] ?? "/");
      next();
    });
  },
});

/**
 * Copies the build in `from` to `to`, with the guard's Worker reporter at the end of
 * every script, and gives `to`. The server sends these files, so that the browser
 * gets each script untouched, and the same bytes at every request.
 */
function watchedCopy(from: string, to: string): string {
  cpSync(from, to, { recursive: true });
  for (const name of readdirSync(to, { recursive: true, encoding: "utf8" })) {
    if (!name.endsWith(".js")) continue;
    const script = join(to, name);
    writeFileSync(script, withWorkerReporter(readFileSync(script, "utf8")));
  }
  return to;
}

/**
 * Comes before the script of a service worker. That of a worker which runs for the first
 * time is not activated yet.
 */
const SLOW_RESTARTS = `
if (globalThis.serviceWorker.state === "activated") {
  const end = Date.now() + 2000;
  while (Date.now() < end);
  const { match } = CacheStorage.prototype;
  CacheStorage.prototype.match = async function (...args) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return match.apply(this, args);
  };
}
`;

/** Every test gets a server at a port, and so with an origin, of its own. */
export const test = base.extend<{ server: UpdateServer }>({
  // With the scripts intercepted, Chrome can install the same service worker anew
  // at every load once it has taken over, and the tabs then reload without end.
  interceptsScripts: false,
  // eslint-disable-next-line no-empty-pattern -- Playwright demands a pattern here.
  server: async ({}, use, testInfo) => {
    // A link to a build, which one rename replaces: no request meets half of one.
    const served = testInfo.outputPath("served");
    /** Makes the served link lead to `target`, in one step. */
    const point = (target: string) => {
      symlinkSync(target, `${served}-next`);
      renameSync(`${served}-next`, served);
    };
    mkdirSync(testInfo.outputDir, { recursive: true });
    const old = watchedCopy(resolve("dist"), testInfo.outputPath("a"));
    point(old);
    const holds = new Map<string, Promise<void>>();
    const releases: (() => void)[] = [];
    const server = await preview({
      configFile: false,
      logLevel: "warn",
      plugins: [holdingPlugin(holds), headersPlugin()],
      build: { outDir: served },
      preview: { port: 0 },
    });

    await use({
      url: new URL(server.resolvedUrls?.local[0] ?? "").origin,
      release: () =>
        point(watchedCopy(newVersionDirectory(), testInfo.outputPath("b"))),
      slowDownRestarts() {
        const script = join(old, "sw.js");
        writeFileSync(script, SLOW_RESTARTS + readFileSync(script, "utf8"));
      },
      hold(path) {
        /** Answers the held requests; the promise below replaces it with its resolver. */
        let letGo = () => {};
        holds.set(path, new Promise((resolve) => (letGo = resolve)));
        releases.push(letGo);
        return letGo;
      },
    });

    // A request that still waits would keep the server open.
    for (const release of releases) release();
    await server.close();
  },
  baseURL: ({ server }, use) => use(server.url),
});

export { expect } from "./test.ts";
