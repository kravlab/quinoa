// The Vite side of the one header file: the build ships it to the host, and
// `vite preview` serves by it as the end-to-end test server (BUILD-21, QA-10).
import type { OutgoingHttpHeaders, ServerResponse } from "node:http";
import { resolve } from "node:path";

import type { Plugin } from "vite";

import {
  headersFor,
  readHeaderRules,
  toHeadersFile,
  type HeaderRule,
} from "./headers.ts";

/**
 * Makes `headers`, what the rules give a path, the last word on its response.
 * Vite writes its own after this plugin ran: `Cache-Control: no-cache` on every
 * file and page, and a content type. A host sends a cache policy only where a
 * rule gives one, so Vite's is dropped everywhere else. All of it happens when
 * the head is written, the one moment no later handler can undo.
 */
function enforceOnResponse(
  response: ServerResponse,
  headers: Record<string, string>,
): void {
  const owned = new Set(
    ["Cache-Control", ...Object.keys(headers)].map((name) =>
      name.toLowerCase(),
    ),
  );
  const writeHead = response.writeHead;
  response.writeHead = (status: number, ...rest: unknown[]) => {
    // Vite's static handler passes headers here, which would beat ours.
    const passed = rest.find((arg) => typeof arg === "object") as
      OutgoingHttpHeaders | undefined;
    for (const name of Object.keys(passed ?? {})) {
      if (owned.has(name.toLowerCase())) delete passed?.[name];
    }
    response.removeHeader("Cache-Control");
    for (const [name, value] of Object.entries(headers)) {
      response.setHeader(name, value);
    }
    return Reflect.apply(writeHead, response, [status, ...rest]);
  };
}

/**
 * Applies `headers.json` to the build and to the preview: that of the Vite root, or
 * of the directory `rulesIn` for a page with a root of its own.
 */
export function headersPlugin({ rulesIn }: { rulesIn?: string } = {}): Plugin {
  let rules: HeaderRule[] = [];
  return {
    name: "quinoa:headers",
    config: () => ({
      // Without this Vite answers a missing file with index.html and status
      // 200, and a test would not see a missing chunk as the failure it is.
      appType: "mpa",
      // Vite's preview grants localhost origins CORS access; no rule does.
      preview: { cors: false },
    }),
    // Read here, so that a malformed rule stops every command before any work.
    configResolved(config) {
      rules = readHeaderRules(resolve(rulesIn ?? config.root, "headers.json"));
    },
    // Registered ahead of Vite's own handlers, so that no response escapes.
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        // A host matches its rules against the path, without the query.
        const [path = "/"] = (request.url ?? "/").split("?");
        enforceOnResponse(response, headersFor(rules, path));
        next();
      });
    },
    /**
     * Emitted as an asset, so that the file reaches dist with the build the
     * host deploys and cannot lag behind headers.json.
     */
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: toHeadersFile(rules),
      });
    },
  };
}
