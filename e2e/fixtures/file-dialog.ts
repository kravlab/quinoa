// The files that the tests give the app, and the system file dialog that they come
// from, which Playwright cannot drive.
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { onPhone } from "./device.ts";
import { answerFileInputs } from "./file-input.ts";
import { replaceOpenFilePicker } from "./open-file-picker.ts";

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

/** What a test tells the replaced dialog and asks of it. */
export interface FileDialog {
  /** The next dialog ends with these files picked. */
  willPick(...files: TestFile[]): Promise<void>;
  /** The next dialog is closed without a pick. */
  willCancel(): Promise<void>;
  /** Whether each dialog that the app has shown takes several files. */
  calls(): Promise<unknown[]>;
}

/**
 * Answers the file dialogs of `page`, whichever API the app shows them with; call
 * it before the page is loaded. The answers are given after the load, one per
 * dialog. A dialog that no answer was given for fails, which the guard sees.
 */
export const replaceFileDialog = (page: Page): Promise<FileDialog> =>
  onPhone() ? answerFileInputs(page) : replaceOpenFilePicker(page);
