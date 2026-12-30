// Renders the PNG icons of the manifest from the app's SVG icon, with the Chrome
// that the browser tests run in. Its output is committed.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Browser } from "playwright";

import { APP_ICONS, iconPage, type AppIcon } from "./app-icon-files.ts";
import { browserChannel } from "./browser-channel.ts";

/** Draws `svg` on a black square of the icon's size and saves it to `path`. */
async function renderIcon(
  browser: Browser,
  svg: string,
  icon: AppIcon,
  path: string,
): Promise<void> {
  const page = await browser.newPage({
    viewport: { width: icon.size, height: icon.size },
  });
  await page.setContent(iconPage(svg, icon));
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

// Only a direct run writes into the repository; an import must not.
if (import.meta.main) {
  await writeAppIcons(
    readFileSync(new URL("../src/app/icon.svg", import.meta.url), "utf8"),
    fileURLToPath(new URL("../public/", import.meta.url)),
  );
}
