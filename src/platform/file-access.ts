// Which FileAccess the running browser gets (STORE-14, STORE-20).
import type { FileAccess } from "../core/file-access.ts";
import { createInputFileAccess } from "./input-file-access.ts";
import { createSystemFileAccess } from "./system-file-access.ts";

declare global {
  interface Navigator {
    /** User-Agent Client Hints: missing from lib.dom, and only in Chromium. */
    readonly userAgentData?: { readonly platform: string };
  }
}

/** What of a browser decides which FileAccess it gets. */
export interface FileDialogSupport {
  /** The platform of its User-Agent Client Hints, where it has them. */
  readonly platform: string | undefined;
  /** Whether it has showOpenFilePicker. */
  readonly hasSystemDialog: boolean;
}

/** The support of the running browser. */
function runningBrowser(): FileDialogSupport {
  return {
    platform: navigator.userAgentData?.platform,
    hasSystemDialog: typeof window.showOpenFilePicker === "function",
  };
}

/**
 * The FileAccess for a browser with this support: the system dialog where there
 * is one, except on Android, and else an input that picks again every time. An
 * Android browser without User-Agent Client Hints has no showOpenFilePicker, so
 * it gets the input too.
 */
export function createFileAccess(
  support: FileDialogSupport = runningBrowser(),
): FileAccess {
  return support.hasSystemDialog && support.platform !== "Android"
    ? createSystemFileAccess()
    : createInputFileAccess();
}
