// What the tests of dictionaries pick, and how they reach the dictionary settings
// and the Translation pop-up.
import { readdirSync, readFileSync } from "node:fs";

import type { Page, Worker } from "@playwright/test";

import { dictionaryFiles } from "../../scripts/stardict/format.ts";
import { textFile, type FileDialog, type TestFile } from "./file-dialog.ts";
import { openVideo } from "./player.ts";
import { srt } from "./subtitle-text.ts";
import { expect } from "./test.ts";

const fixtures = new URL("../../tests/fixtures/stardict/", import.meta.url);

/** The booknames of the fixtures of QA-25 that the tests import. */
export const PLAIN = "Quinoa fixture: plain text";
export const COMPRESSED = "Quinoa fixture: compressed";
export const TYPED = "Quinoa fixture: typed fields";

/** The files of one StarDict fixture (QA-25). */
export function fixtureFiles(name: string): TestFile[] {
  return readdirSync(fixtures)
    .filter((file) => file.startsWith(`${name}.`))
    .map((file) => ({
      name: file,
      content: readFileSync(new URL(file, fixtures)),
    }));
}

/**
 * The files of a dictionary made up by a test, with one HTML article for each
 * Headword. Only another `bookname` or other Headwords make it another dictionary
 * for DICT-31; the articles do not.
 */
export function htmlDictionaryFiles(
  bookname: string,
  articles: Readonly<Record<string, string>>,
): TestFile[] {
  const files = dictionaryFiles({
    name: "made-up",
    bookname,
    version: "2.4.2",
    types: "h",
    offsetBits: 32,
    compressed: false,
    entries: Object.entries(articles).map(([headword, text]) => ({
      headword,
      synonyms: [],
      fields: [{ type: "h", text }],
    })),
  });
  return [...files].map(([name, content]) => ({ name, content }));
}

/**
 * The two Hunspell files of a pick, in UTF-8: an .aff of these lines and a .dic
 * of these entries, which get their count as its first line.
 */
export const hunspellPair = (
  aff: readonly string[],
  entries: readonly string[],
): TestFile[] => [
  textFile("en.aff", [...aff, ""].join("\n")),
  textFile("en.dic", [entries.length, ...entries, ""].join("\n")),
];

/**
 * Every Notice on the screen but the one that the browser may delete what is
 * stored, which the first import brings.
 */
export const otherNotices = (page: Page) =>
  page
    .getByRole("alert")
    .or(page.getByRole("status"))
    .filter({ hasNotText: "The browser may delete" });

/** The dictionary settings. */
export const settings = (page: Page) =>
  page.getByRole("region", { name: "Dictionaries" });

/** The rows of all dictionaries in the settings. */
export const rows = (page: Page) => settings(page).getByRole("listitem");

/** The row of the dictionary with exactly this name. */
export const row = (page: Page, name: string) =>
  settings(page).getByRole("group", { name, exact: true });

/** The button that picks new dictionaries. */
export const addButton = (page: Page) =>
  settings(page).getByRole("button", { name: "Add dictionaries" });

/** The button of a row that enables its dictionary, there once it is imported. */
export const enabledButton = (page: Page, name: string) =>
  row(page, name).getByRole("button", { name: "Enabled", exact: true });

/**
 * Picks `files` in the open settings and waits until the dictionaries with these
 * booknames are imported.
 */
export async function importDictionaries(
  page: Page,
  dialog: FileDialog,
  files: readonly TestFile[],
  ...booknames: readonly string[]
) {
  await dialog.willPick(...files);
  await addButton(page).click();
  for (const bookname of booknames) {
    await expect(enabledButton(page, bookname)).toBeVisible();
  }
}

/** The Translation pop-up that is open for this Word. */
export const popUp = (page: Page, word: string) =>
  page.getByRole("dialog", { name: word, exact: true });

/** Clicks a Word of Track 1 and waits for its pop-up, which it returns. */
export async function clickWord(page: Page, word: string) {
  await page.getByTestId("track-1").getByText(word, { exact: true }).click();
  await expect(popUp(page, word)).toBeVisible();
  return popUp(page, word);
}

/** The dictionary Worker, which has started for certain after an import. */
export function dictionaryWorker(page: Page): Worker {
  const worker = page
    .workers()
    .find((one) => one.url().includes("/dictionary-worker-"));
  if (!worker) throw new Error("The page has no dictionary Worker.");
  return worker;
}

/** What `openWithText` and `openSettings` show; every part has a default. */
interface Shown {
  /** The text of the only Cue, with single spaces between its Words. */
  readonly text?: string;
  /**
   * The base name of the video fixture. Pages that are open together need one
   * each: they share the files that the replaced dialog writes.
   */
  readonly video?: string;
}

const TEXT = "Do not panic";

/** Loads the app and opens a video with one Cue, which lasts all of it. */
export const openWithText = (
  page: Page,
  { text = TEXT, video = "timecode" }: Shown = {},
) =>
  openVideo(page, `${video}.mp4`, textFile(`${video}.srt`, srt([0, 6, text])));

/**
 * The same, and opens the dictionary settings from the pop-up of the first Word.
 * Only while no dictionary is stored: with an enabled one the pop-up has its Tab
 * in place of the button.
 */
export async function openSettings(page: Page, shown: Shown = {}) {
  const dialog = await openWithText(page, shown);
  const [first = ""] = (shown.text ?? TEXT).split(" ");
  const opened = await clickWord(page, first);
  await opened.getByRole("button", { name: "Connect a dictionary" }).click();
  await expect(settings(page)).toBeVisible();
  return dialog;
}
