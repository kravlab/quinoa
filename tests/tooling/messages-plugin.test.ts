// The message plugin through the real Vite build and dev server: the static
// markup gets its texts from a catalog (ERR-13, UI-7).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { build, createServer } from "vite";
import { afterEach, describe, expect, it } from "vitest";

import { messagesPlugin } from "../../scripts/vite-messages-plugin.ts";
import {
  createViteFixture,
  viteConfig,
  type ViteFixture,
} from "./vite-fixture.ts";

/** An invented catalog with every character that markup gives a meaning. */
const CATALOG: Record<string, string> = {
  "page.title": "Cups & saucers",
  "page.note": `<b> "5 > 4" isn't $& new`,
};

/**
 * The lookup the plugin receives: a plain object access, as the app's own, so
 * that a name every object inherits is not mistaken for a message.
 */
const lookup = (key: string): string | undefined => CATALOG[key];

let fixture: ViteFixture | undefined;

afterEach(() => {
  fixture?.remove();
});

/** Builds `html` as the index page of a project and returns what was written. */
async function buildPage(html: string): Promise<string> {
  fixture = createViteFixture({ "index.html": html });
  await build(viteConfig(fixture.root, [messagesPlugin({ lookup })]));
  return readFileSync(join(fixture.root, "dist/index.html"), "utf8");
}

describe("the build", () => {
  it("writes the message of each token, escaped for text and attributes", async () => {
    const page = await buildPage(
      '<!doctype html><title>{{page.title}}</title><p title="{{page.note}}">{{page.note}}</p>\n',
    );

    expect(page).toBe(
      '<!doctype html><title>Cups &amp; saucers</title><p title="&lt;b&gt; &quot;5 &gt; 4&quot; isn&#39;t $&amp; new">&lt;b&gt; &quot;5 &gt; 4&quot; isn&#39;t $&amp; new</p>\n',
    );
  });

  it.each(["page.gone", "constructor", ""])(
    'fails on the unknown key "%s" and names it',
    async (key) => {
      await expect(buildPage(`<p>{{${key}}}</p>\n`)).rejects.toThrow(
        `index.html: unknown message key "${key}"`,
      );
    },
  );
});

describe("the dev server", () => {
  it("serves the page with its messages", async () => {
    fixture = createViteFixture({
      "index.html": "<!doctype html><p>{{page.title}}</p>\n",
    });
    const server = await createServer({
      ...viteConfig(fixture.root, [messagesPlugin({ lookup })]),
      // Any free port: tests must not collide with a running server.
      server: { port: 0 },
    });
    try {
      await server.listen();
      const response = await fetch(
        new URL(server.resolvedUrls?.local[0] ?? ""),
      );

      expect(await response.text()).toContain("<p>Cups &amp; saucers</p>");
    } finally {
      await server.close();
    }
  });
});
