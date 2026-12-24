// Stands in for the system file dialog, which Playwright cannot drive. The app
// still gets real FileSystemFileHandles: of copies that the test writes into the
// origin private file system (OPFS) of the page.
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

/** A file for the user to pick. */
export interface TestFile {
  readonly name: string;
  readonly content: Buffer;
}

/** The video fixture of that name (QA-24). */
export function videoFixture(name: string): TestFile {
  const url = new URL(`../../tests/fixtures/video/${name}`, import.meta.url);
  return { name, content: readFileSync(url) };
}

/** A file that is no video, made up here, holding `text` in UTF-8. */
export function textFile(
  name: string,
  text = "Made up by a test.\n",
): TestFile {
  return { name, content: Buffer.from(text) };
}

/** What the replaced dialog keeps in the page. */
interface DialogState {
  /** One entry per dialog to come: the names to pick, or null to cancel. */
  readonly answers: (readonly string[] | null)[];
  /** The options of each dialog shown so far. */
  readonly calls: unknown[];
}

/** Where the page keeps that state. */
type DialogWindow = Window & { quinoaFileDialog: DialogState };

/** What a test tells the replaced dialog and asks of it. */
export interface FileDialog {
  /** The next dialog ends with these files picked. */
  willPick(...files: TestFile[]): Promise<void>;
  /** The next dialog is closed without a pick. */
  willCancel(): Promise<void>;
  /** The options the app has shown each dialog with. */
  calls(): Promise<unknown[]>;
}

/**
 * Replaces showOpenFilePicker in `page`; call it before the page is loaded. The
 * answers are given after the load, one per dialog, and do not survive a reload.
 * A dialog that no answer was given for fails, which the guard sees.
 */
export async function replaceFileDialog(page: Page): Promise<FileDialog> {
  await page.addInitScript(() => {
    const state: DialogState = { answers: [], calls: [] };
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
