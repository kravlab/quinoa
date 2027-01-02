// The composition root (ARCH-3, ARCH-6): the one place that connects the
// platform to core and picks the UI.
import { createApp, type App } from "../core/app.ts";
import { findMissingApis } from "../core/start-check.ts";
import { chooseUi, type UiKind } from "../core/ui-choice.ts";
import { createApiDetector } from "../platform/api-detector.ts";
import { createAppInstaller } from "../platform/browser-app-installer.ts";
import { BrowserOrConversionEngine } from "../platform/browser-or-conversion-engine.ts";
import { createStorageQuota } from "../platform/browser-storage-quota.ts";
import { createOtherTabs } from "../platform/broadcast-other-tabs.ts";
import { createCharsetDetector } from "../platform/charset-detector.ts";
import { createConsoleLogger } from "../platform/console-logger.ts";
import { createConversionDecoder } from "../platform/decoder-store.ts";
import { WorkerDictionaryStore } from "../platform/dictionary-store.ts";
import { createDocumentFullscreen } from "../platform/document-fullscreen.ts";
import { createFileAccess } from "../platform/file-access.ts";
import { createIndexedDbStorage } from "../platform/indexed-db-storage.ts";
import { watchMissingFiles } from "../platform/missing-files.ts";
import { createPageReload } from "../platform/page-reload.ts";
import {
  watchPageHidden,
  watchPageUnload,
  watchPageVisible,
} from "../platform/page-visibility.ts";
import { createIdGenerator } from "../platform/random-id-generator.ts";
import { registerServiceWorker } from "../platform/service-worker-registration.ts";
import { createAppUpdates } from "../platform/service-worker-updates.ts";
import { createReloadMemory } from "../platform/session-reload-memory.ts";
import { createHasher } from "../platform/subtle-hasher.ts";
import { createSystemClock } from "../platform/system-clock.ts";
import { createTextDecoding } from "../platform/text-decoding.ts";
import { watchUncaughtErrors } from "../platform/uncaught-errors.ts";

/** What a UI module exports. */
interface UiModule {
  mountUi(target: Element, app: App): void;
}

/** One dynamic import per UI, so that a start downloads only its own (UI-1). */
const uis: Record<UiKind, () => Promise<UiModule>> = {
  desktop: () => import("../ui/desktop/index.ts"),
  mobile: () => import("../ui/mobile/index.ts"),
};

/**
 * Loads and starts the UI that the user has chosen, or else the one that fits the
 * primary pointer (UI-2).
 */
async function startUi(app: App): Promise<void> {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const kind = chooseUi(await app.uiChoiceAtStart, coarse);
  const { mountUi } = await uis[kind]();
  mountUi(document.body, app);
  app.uiStarted();
}

// Before anything is awaited: the browser does not repeat an offer (BUILD-19).
const appInstaller = createAppInstaller();
const missing = await findMissingApis(createApiDetector());
const unsupported = document.querySelector("#unsupported");
if (missing.length > 0) {
  unsupported?.toggleAttribute("data-shown", true);
} else {
  // Removed before the UI is loaded, so that a slow download cannot let the
  // stylesheet show the page in a supported browser.
  unsupported?.remove();
  const conversionDecoder = createConversionDecoder();
  const app = createApp({
    fileAccess: createFileAccess(),
    // One engine per file, whatever it is: it chooses between the browser and
    // Conversion by itself (ARCH-11).
    createEngine: () => new BrowserOrConversionEngine(conversionDecoder),
    conversionDecoder,
    textDecoding: createTextDecoding(),
    charsetDetector: createCharsetDetector(),
    // Only those from outside core, which adds the imported dictionaries itself.
    translationSourceTypes: [],
    fullscreen: createDocumentFullscreen(),
    appInstaller,
    // This module is the entry script of the build.
    appUpdates: createAppUpdates(import.meta.url),
    storage: createIndexedDbStorage(),
    otherTabs: createOtherTabs(),
    dictionaryStore: new WorkerDictionaryStore({
      // `app` is not there yet, but an error arrives only as a later message.
      onUncaughtError: (cause) => app.reportUnexpectedError(cause),
    }),
    storageQuota: createStorageQuota(),
    hasher: createHasher(),
    clock: createSystemClock(),
    idGenerator: createIdGenerator(),
    logger: createConsoleLogger(),
    buildVersion: import.meta.env.QUINOA_BUILD_VERSION,
    reloadPage: createPageReload(),
    reloadMemory: createReloadMemory(),
  });
  // Both listen before the UI is loaded. A failed download reloads the page once
  // (BUILD-15), and is also left to reject this module, so that the second one logs
  // it (ERR-14); with no UI, no Notice can show it.
  watchMissingFiles(() => app.fileMissing());
  watchUncaughtErrors((cause) => app.reportUnexpectedError(cause));
  // Both, because either one alone misses some of the ways a page ends.
  watchPageHidden(() => app.pageHidden());
  watchPageUnload(() => app.pageHidden());
  // A hidden page may have been frozen, and its messages from other tabs late.
  watchPageVisible(() => app.pageVisible());
  await startUi(app);
  // Last, so that its downloads do not slow the start (BUILD-7). Only a build has
  // the script.
  if (import.meta.env.PROD) {
    registerServiceWorker().catch((cause) => app.reportUnexpectedError(cause));
  }
}
