// Runs the benchmark page in the Chrome of a target (QA-19).
import { chromium, type BrowserContext, type Page } from "playwright";

import {
  closeTunnel,
  connectDevice,
  launchChrome,
  openTunnel,
} from "../android-device.ts";
import { browserChannel } from "../browser-channel.ts";
import type {
  BenchmarkMeasurements,
  BenchmarkPage,
  BenchmarkRequest,
} from "./measurements.ts";
import type { OnEnd } from "./run-within.ts";
import type { Target } from "./settings.ts";

/** How a page of the server at `port` gets a browser with nothing stored. */
type Launch = (port: number, onEnd: OnEnd) => Promise<BrowserContext>;

const LAUNCHES: Readonly<Record<Target, Launch>> = {
  async linux(_port, onEnd) {
    // With a profile on the disk, as that of a user: in the private context that
    // Playwright makes otherwise, the import was half as slow again. Playwright
    // deletes the profile.
    const context = await chromium.launchPersistentContext("", {
      channel: browserChannel(),
    });
    onEnd(() => context.close());
    return context;
  },
  async android(port, onEnd) {
    const device = await connectDevice();
    onEnd(() => device.close());
    await openTunnel(device, port);
    onEnd(() => closeTunnel(device, port));
    const context = await launchChrome(device);
    onEnd(() => context.close());
    return context;
  },
};

/** Rejects at the first error that the page or one of its Workers shows. */
function firstError(page: Page): Promise<never> {
  return new Promise((_, reject) => {
    page.on("pageerror", reject);
    page.on("crash", () => reject(new Error("The benchmark page crashed.")));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      reject(new Error(`An error on the console: ${message.text()}`));
    });
  });
}

/** The product and full version of the browser, which its user agent hides. */
async function versionOf(context: BrowserContext, page: Page): Promise<string> {
  const session = await context.newCDPSession(page);
  const { product } = await session.send("Browser.getVersion");
  return product;
}

/** Opens the page on `target`, runs its benchmarks and names the browser. */
export async function measureIn(
  target: Target,
  { port, request }: { port: number; request: BenchmarkRequest },
  onEnd: OnEnd,
): Promise<{ browser: string; measurements: BenchmarkMeasurements }> {
  const context = await LAUNCHES[target](port, onEnd);
  const page = await context.newPage();
  /** The work itself, which any error of the page ends. */
  const measure = async () => {
    // Only the time limit of the run counts.
    await page.goto(`http://localhost:${port}/`, { timeout: 0 });
    const measurements = await page.evaluate(
      (asked) => (globalThis as unknown as BenchmarkPage).runBenchmarks(asked),
      request,
    );
    return { browser: await versionOf(context, page), measurements };
  };
  return Promise.race([firstError(page), measure()]);
}
