// Turns the browser under test into one that lacks an API.
import type { BrowserContext } from "@playwright/test";

import { withWorkerReporter } from "./guard.ts";

/** Takes one API away from a context, before its first page opens. */
export type Removal = (context: BrowserContext) => Promise<unknown>;

/**
 * Removes createSyncAccessHandle, which only Workers have and no init script
 * reaches, by changing the script of the Worker that looks for it.
 */
export const removeSyncAccessHandle: Removal = (context) =>
  context.route("**/assets/sync-access-probe-*.js", async (route) => {
    const response = await route.fetch();
    const script = await response.text();
    await route.fulfill({
      response,
      body: withWorkerReporter(
        `delete FileSystemFileHandle.prototype.createSyncAccessHandle;\n${script}`,
      ),
    });
  });

/**
 * Leaves TextDecoder with UTF-8 alone, as in a browser built without the legacy
 * encodings: it cannot be removed, only made to know fewer labels.
 */
export const removeLegacyEncodings: Removal = (context) =>
  context.addInitScript(() => {
    const Full = TextDecoder;
    globalThis.TextDecoder = class extends Full {
      constructor(
        label = "utf-8",
        options?: ConstructorParameters<typeof Full>[1],
      ) {
        if (label.toLowerCase() !== "utf-8") {
          throw new RangeError(`unknown encoding ${label}`);
        }
        super(label, options);
      }
    };
  });

/** Removes the members at `paths`, such as "navigator.locks", from every page. */
export function removeFromPages(...paths: string[]): Removal {
  return (context) =>
    context.addInitScript((paths) => {
      for (const path of paths) {
        const names = path.split(".");
        const member = names.pop() ?? "";
        const owner = names.reduce<object>(
          (object, name) => (object as Record<string, object>)[name] as object,
          globalThis,
        );
        // It may live on a prototype, as navigator.locks does.
        let holder: object | null = owner;
        while (holder && !Object.hasOwn(holder, member)) {
          holder = Object.getPrototypeOf(holder) as object | null;
        }
        // A silent miss would leave the test checking nothing.
        if (!holder || !Reflect.deleteProperty(holder, member)) {
          throw new Error(`cannot remove ${path}`);
        }
      }
    }, paths);
}
