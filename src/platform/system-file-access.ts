// FileAccess of desktop Chromium, on File System Access (STORE-14); file-access.ts
// says which browser gets it.
import type { FileAccess, PickedFile } from "../core/file-access.ts";
import { LocalFile } from "./local-file.ts";
import { UnreadableFile } from "./unreadable-file.ts";

/** Shows the system file dialog and gives the handles of what was chosen. */
export type ShowFileDialog = (options: {
  readonly multiple: boolean;
}) => Promise<readonly FileSystemFileHandle[]>;

declare global {
  interface Window {
    /**
     * Missing from lib.dom, which has only what every browser engine has; so a
     * browser may lack it.
     */
    showOpenFilePicker?: ShowFileDialog;
  }
}

/**
 * The file of `handle`. One deleted or moved since the dialog has none, and is
 * given as a file that cannot be read.
 */
async function pickedFile(handle: FileSystemFileHandle): Promise<PickedFile> {
  try {
    return new LocalFile(await handle.getFile());
  } catch (cause) {
    return new UnreadableFile(handle.name, cause);
  }
}

/**
 * Lets the user pick files in the dialog that `showDialog` shows: the one of the
 * browser, unless a test cannot use it. Any failure of it but a closed dialog
 * rejects the pick.
 */
export function createSystemFileAccess(
  // Called on window, because the method refuses any other `this`.
  showDialog: ShowFileDialog = (options) => window.showOpenFilePicker!(options),
): FileAccess {
  /** The handles chosen in a dialog; none when the user closes it. */
  const choose = async (
    multiple: boolean,
  ): Promise<readonly FileSystemFileHandle[]> => {
    try {
      return await showDialog({ multiple });
    } catch (cause) {
      // The one rejection that is no failure: the user closed the dialog.
      if (cause instanceof DOMException && cause.name === "AbortError") {
        return [];
      }
      throw cause;
    }
  };
  return {
    async pick() {
      return Promise.all((await choose(true)).map(pickedFile));
    },
    async pickOne() {
      const [handle] = await choose(false);
      return handle ? pickedFile(handle) : null;
    },
  };
}
