// The host of the app while a new version is released (QA-12): a server of its own
// for each test, which has build A until the test puts B in its place.
import { mkdirSync, renameSync, symlinkSync } from "node:fs";
import { resolve } from "node:path";

import { preview, type Plugin } from "vite";

import { headersPlugin } from "../../scripts/vite-headers-plugin.ts";
import { newVersionDirectory } from "./new-version.ts";
import { test as base } from "./test.ts";

/** What a test tells the host of the app. */
export interface UpdateServer {
  readonly url: string;
  /** Replaces A by B, whose files are then the only ones there are. */
  release(): void;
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

/** Every test gets a server at a port, and so with an origin, of its own. */
export const test = base.extend<{ server: UpdateServer }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright demands a pattern here.
  server: async ({}, use, testInfo) => {
    // A link to the build, which one rename replaces: no request meets half of one.
    const served = testInfo.outputPath("served");
    /** Makes the served link lead to `target`, in one step. */
    const point = (target: string) => {
      symlinkSync(target, `${served}-next`);
      renameSync(`${served}-next`, served);
    };
    mkdirSync(testInfo.outputDir, { recursive: true });
    point(resolve("dist"));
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
      release: () => point(newVersionDirectory()),
      hold(path) {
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
