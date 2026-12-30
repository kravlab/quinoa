// FileAccess that picks again every time, on <input type=file> (STORE-14,
// STORE-20).
import type { FileAccess } from "../core/file-access.ts";
import { LocalFile } from "./local-file.ts";

/**
 * Shows the system file dialog and gives the files that were chosen; none when
 * the user closes it.
 */
export type ShowFileInput = (options: {
  readonly multiple: boolean;
}) => Promise<readonly File[]>;

/**
 * The dialog of the browser, opened from an input that is never put into the
 * page. Each pick takes a new one: an input that already holds files reports
 * "cancel" when the same ones are picked again.
 */
function showInputDialog({
  multiple,
}: Parameters<ShowFileInput>[0]): ReturnType<ShowFileInput> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.addEventListener("change", () => resolve([...(input.files ?? [])]));
    input.addEventListener("cancel", () => resolve([]));
    input.showPicker();
  });
}

/**
 * Lets the user pick files in the dialog that `showDialog` shows. Nothing of a
 * pick is stored (STORE-14). Any failure of the dialog rejects the pick.
 */
export function createInputFileAccess(
  showDialog: ShowFileInput = showInputDialog,
): FileAccess {
  /** The files chosen in one dialog, as core sees them. */
  const choose = async (multiple: boolean): Promise<readonly LocalFile[]> =>
    (await showDialog({ multiple })).map((file) => new LocalFile(file));
  return {
    pick: () => choose(true),
    async pickOne() {
      const [file] = await choose(false);
      return file ?? null;
    },
  };
}
