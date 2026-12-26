// The composition root (ARCH-3, ARCH-6): the one place that connects the
// platform to core and picks the UI.
import { createApp, type App } from "../core/app.ts";
import { findMissingApis } from "../core/start-check.ts";
import { chooseUi, type UiKind } from "../core/ui-choice.ts";
import { createApiDetector } from "../platform/api-detector.ts";
import { createStorageQuota } from "../platform/browser-storage-quota.ts";
import { createCharsetDetector } from "../platform/charset-detector.ts";
import { createConsoleLogger } from "../platform/console-logger.ts";
import { WorkerDictionaryStore } from "../platform/dictionary-store.ts";
import { createDocumentFullscreen } from "../platform/document-fullscreen.ts";
import { createIndexedDbStorage } from "../platform/indexed-db-storage.ts";
import { watchPageHidden, watchPageUnload } from "../platform/page-hidden.ts";
import { createIdGenerator } from "../platform/random-id-generator.ts";
import { createHasher } from "../platform/subtle-hasher.ts";
import { createSystemClock } from "../platform/system-clock.ts";
import { createSystemFileAccess } from "../platform/system-file-access.ts";
import { createTextDecoding } from "../platform/text-decoding.ts";
import { watchUncaughtErrors } from "../platform/uncaught-errors.ts";
import { VideoElementEngine } from "../platform/video-element-engine.ts";

/** What a UI module exports; one that shows no video yet takes no app. */
interface UiModule {
  mountUi(target: Element, app: App): void;
}

/** One dynamic import per UI, so that a start downloads only its own (UI-1). */
const uis: Record<UiKind, () => Promise<UiModule>> = {
  desktop: () => import("../ui/desktop/index.ts"),
  mobile: () => import("../ui/mobile/index.ts"),
};

/** Loads and starts the UI that fits the primary pointer (UI-2). */
async function startUi(app: App): Promise<void> {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const { mountUi } = await uis[chooseUi(coarse)]();
  mountUi(document.body, app);
}

const missing = await findMissingApis(createApiDetector());
const unsupported = document.querySelector("#unsupported");
if (missing.length > 0) {
  unsupported?.toggleAttribute("data-shown", true);
} else {
  // Removed before the UI is loaded, so that a slow download cannot let the
  // stylesheet show the page in a supported browser.
  unsupported?.remove();
  const app = createApp({
    fileAccess: createSystemFileAccess(),
    // The only engine there is, whatever the file (ARCH-11).
    createEngine: () => new VideoElementEngine(),
    textDecoding: createTextDecoding(),
    charsetDetector: createCharsetDetector(),
    // Only those from outside core, which adds the imported dictionaries itself.
    translationSourceTypes: [],
    fullscreen: createDocumentFullscreen(),
    storage: createIndexedDbStorage(),
    dictionaryStore: new WorkerDictionaryStore({
      // `app` is not there yet, but an error arrives only as a later message.
      onUncaughtError: (cause) => app.reportUnexpectedError(cause),
    }),
    storageQuota: createStorageQuota(),
    hasher: createHasher(),
    clock: createSystemClock(),
    idGenerator: createIdGenerator(),
    logger: createConsoleLogger(),
    reloadPage: () => location.reload(),
  });
  // Listens before the UI is loaded (ERR-14). A failed download is left to
  // reject this module, so that these handlers log it; with no UI, no Notice
  // can show it.
  watchUncaughtErrors((cause) => app.reportUnexpectedError(cause));
  // Both, because either one alone misses some of the ways a page ends.
  watchPageHidden(() => app.pageHidden());
  watchPageUnload(() => app.pageHidden());
  await startUi(app);
}
