// The composition root (ARCH-3, ARCH-6): the one place that connects the
// platform to core and picks the UI.
import { findMissingApis } from "../core/start-check.ts";
import { chooseUi, type UiKind } from "../core/ui-choice.ts";
import { createApiDetector } from "../platform/api-detector.ts";

/** One dynamic import per UI, so that a start downloads only its own (UI-1). */
const uis: Record<UiKind, () => Promise<{ mountUi(target: Element): void }>> = {
  desktop: () => import("../ui/desktop/index.ts"),
  mobile: () => import("../ui/mobile/index.ts"),
};

/** Loads and starts the UI that fits the primary pointer (UI-2). */
async function startUi(): Promise<void> {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const { mountUi } = await uis[chooseUi(coarse)]();
  mountUi(document.body);
}

const missing = await findMissingApis(createApiDetector());
const unsupported = document.querySelector("#unsupported");
if (missing.length > 0) {
  unsupported?.toggleAttribute("data-shown", true);
} else {
  // Removed before the UI is loaded, so that a slow download cannot let the
  // stylesheet show the page in a supported browser.
  unsupported?.remove();
  // A failed download is left to reject this module: the browser then reports
  // an uncaught error, which no handler here could improve on yet.
  await startUi();
}
