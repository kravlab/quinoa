// Answers the dialog of <input type=file>, which the app picks files with on
// Android (STORE-14). The browser shows none under Playwright: it tells of the
// input instead, which is the app's own.
import type { Page } from "@playwright/test";

import type { FileDialog, TestFile } from "./file-dialog.ts";

/** What each page has been told: one for all calls, as its listener stays. */
const dialogs = new WeakMap<Page, FileDialog>();

/** Answers the dialogs of the file inputs of `page`, now and after a reload. */
export async function answerFileInputs(page: Page): Promise<FileDialog> {
  const known = dialogs.get(page);
  if (known) return known;

  /** One entry per dialog to come: the files to pick, or null to cancel. */
  const answers: (readonly TestFile[] | null)[] = [];
  /** The options of each dialog shown so far, as showOpenFilePicker has them. */
  const calls: unknown[] = [];
  page.on("filechooser", async (chooser) => {
    calls.push({ multiple: chooser.isMultiple() });
    const files = answers.shift();
    if (files) {
      const payloads = files.map(({ name, content }) => ({
        name,
        // Android may not know the type of a file, and the app asks for none.
        mimeType: "",
        buffer: content,
      }));
      return chooser.setFiles(payloads);
    }
    // Playwright cannot close a dialog; this is all that the browser does then.
    if (files === null) return chooser.element().dispatchEvent("cancel");
    // From a timer, so that it fails the page, and not this call.
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error("No answer for this dialog.");
      });
    });
  });

  const dialog: FileDialog = {
    willPick: async (...files) => void answers.push(files),
    willCancel: async () => void answers.push(null),
    calls: async () => calls,
  };
  dialogs.set(page, dialog);
  return dialog;
}
