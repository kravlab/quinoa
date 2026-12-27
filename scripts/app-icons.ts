// Renders the PNG icons of the manifest from the app's SVG icon, with the Chrome
// that the browser tests run in. Its output is committed.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Browser } from "playwright";

import { APP_ICONS, type AppIcon } from "./app-icon-files.ts";
import { browserChannel } from "./browser-channel.ts";

/**
 * The share of a maskable icon that the whole drawing gets: it keeps the artwork
 * inside the safe circle, 80 % of the width across.
 */
const MASKABLE_SCALE = 0.8;

/** Draws `svg` on a black square of the icon's size and saves it to `path`. */
async function renderIcon(
  browser: Browser,
  svg: string,
  { size, maskable }: AppIcon,
  path: string,
): Promise<void> {
  const page = await browser.newPage({
    viewport: { width: size, height: size },
  });
  const edge = size * (maskable ? MASKABLE_SCALE : 1);
  const inset = (size - edge) / 2;
  // The black around a smaller drawing continues its own black field.
  await page.setContent(
    `<body style="margin:0;background:#000000"><img style="display:block;margin:${inset}px" width="${edge}" height="${edge}" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`,
  );
  await page.screenshot({ path });
  await page.close();
}

/** Writes every icon below `directory`, replacing what is there. */
async function writeAppIcons(svg: string, directory: string): Promise<void> {
  const browser = await chromium.launch({ channel: browserChannel() });
  try {
    for (const icon of APP_ICONS) {
      const path = join(directory, icon.file);
      mkdirSync(dirname(path), { recursive: true });
      await renderIcon(browser, svg, icon, path);
    }
  } finally {
    await browser.close();
  }
}

await writeAppIcons(
  readFileSync(new URL("../src/app/icon.svg", import.meta.url), "utf8"),
  fileURLToPath(new URL("../public/", import.meta.url)),
);
