// Stands in for showOpenFilePicker, which the app picks files with on a desktop
// (STORE-14). It still gets real FileSystemFileHandles: of copies that the test
// writes into the origin private file system (OPFS) of the page.
import type { Page } from "@playwright/test";

import type { FileDialog } from "./file-dialog.ts";

/** What the replaced dialog keeps in the page. */
interface DialogState {
  /** One entry per dialog to come: the names to pick, or null to cancel. */
  readonly answers: (readonly string[] | null)[];
  /** The options of each dialog shown so far. */
  readonly calls: unknown[];
}

/** Where the page keeps that state. */
type DialogWindow = Window & { quinoaFileDialog: DialogState };

/** Replaces showOpenFilePicker in `page`. The answers do not survive a reload. */
export async function replaceOpenFilePicker(page: Page): Promise<FileDialog> {
  await page.addInitScript(() => {
    const state: DialogState = { answers: [], calls: [] };
    /** Records the call and gives the next answer prepared for it, as copies in OPFS. */
    const showOpenFilePicker = async (options: unknown) => {
      state.calls.push(options);
      const names = state.answers.shift();
      if (names === undefined) throw new Error("No answer for this dialog.");
      if (names === null) {
        throw new DOMException("The user closed the dialog.", "AbortError");
      }
      const root = await navigator.storage.getDirectory();
      return Promise.all(names.map((name) => root.getFileHandle(name)));
    };
    Object.assign(window, { quinoaFileDialog: state, showOpenFilePicker });
  });

  return {
    async willPick(...files) {
      // As base64 in an argument, which the CSP of the app has no say in.
      const encoded = files.map(({ name, content }) => ({
        name,
        base64: content.toString("base64"),
      }));
      await page.evaluate(async (files) => {
        const root = await navigator.storage.getDirectory();
        for (const { name, base64 } of files) {
          const handle = await root.getFileHandle(name, { create: true });
          const writable = await handle.createWritable();
          await writable.write(
            Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)),
          );
          await writable.close();
        }
        (window as unknown as DialogWindow).quinoaFileDialog.answers.push(
          files.map(({ name }) => name),
        );
      }, encoded);
    },
    async willCancel() {
      await page.evaluate(() => {
        (window as unknown as DialogWindow).quinoaFileDialog.answers.push(null);
      });
    },
    calls: () =>
      page.evaluate(
        () => (window as unknown as DialogWindow).quinoaFileDialog.calls,
      ),
  };
}
