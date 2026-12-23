// FileAccess of desktop Chromium, on File System Access (STORE-14).
import type { FileAccess } from "../core/file-access.ts";
import { LocalFile } from "./local-file.ts";

/** Shows the system file dialog and gives the handles of what was chosen. */
export type ShowFileDialog = (options: {
  readonly multiple: true;
}) => Promise<readonly FileSystemFileHandle[]>;

declare global {
  interface Window {
    /** Missing from lib.dom, which has only what every browser engine has. */
    showOpenFilePicker: ShowFileDialog;
  }
}

/**
 * Lets the user pick files in the dialog that `showDialog` shows: the one of the
 * browser, unless a test cannot use it. Any failure of it but a closed dialog
 * rejects the pick.
 */
export function createSystemFileAccess(
  // Called on window, because the method refuses any other `this`.
  showDialog: ShowFileDialog = (options) => window.showOpenFilePicker(options),
): FileAccess {
  return {
    async pick() {
      let handles: readonly FileSystemFileHandle[];
      try {
        handles = await showDialog({ multiple: true });
      } catch (cause) {
        // The one rejection that is no failure: the user closed the dialog.
        if (cause instanceof DOMException && cause.name === "AbortError") {
          return [];
        }
        throw cause;
      }
      const files = await Promise.all(
        handles.map((handle) => handle.getFile()),
      );
      return files.map((file) => new LocalFile(file));
    },
  };
}
