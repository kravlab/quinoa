// What the tests of dictionaries pick, and how they reach the dictionary settings
// and the Translation pop-up.
import { readdirSync, readFileSync } from "node:fs";

import type { Page, Worker } from "@playwright/test";

import { dictionaryFiles } from "../../scripts/stardict/format.ts";
import { tabNames } from "../../src/platform/worker/pool-tabs.ts";
import { chooseInAppMenu } from "./app-menu.ts";
import { dismiss } from "./controls.ts";
import { onPhone } from "./device.ts";
import { textFile, type FileDialog, type TestFile } from "./file-dialog.ts";
import { openVideo } from "./player.ts";
import { boxOf, srt } from "./subtitle-text.ts";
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
 * The files of a dictionary whose import takes seconds, though they are small: its
 * word forms try every rule on every entry of the word list. A rule that makes the
 * Headword itself writes nothing, so the time goes into the trying, during which
 * the Worker lets messages in (ARCH-24).
 */
export function slowDictionaryFiles(bookname: string): TestFile[] {
  const rules = Array<string>(3000).fill("SFX A 0 0 .");
  return [
    ...htmlDictionaryFiles(bookname, { cat: "<p>Slow to import.</p>" }),
    ...hunspellPair(
      ["SET UTF-8", `SFX A Y ${rules.length}`, ...rules],
      Array<string>(3000).fill("cat/A"),
    ),
  ];
}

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
export const dictionarySettings = (page: Page) =>
  page.getByRole("region", { name: "Dictionaries" });

/** Closes them with their button: Back on a phone, where they are a whole view. */
export async function closeDictionarySettings(page: Page) {
  const name = onPhone() ? "Back" : "Close";
  await dictionarySettings(page)
    .getByRole("button", { name, exact: true })
    .click();
  await expect(dictionarySettings(page)).toBeHidden();
}

/**
 * Opens the dictionary settings from the app menu, unless they are still open: on
 * a desktop they stay beside the pop-up of a Word. On a phone that pop-up covers
 * the button of the menu and is closed first.
 */
export async function showDictionarySettings(page: Page) {
  if (await dictionarySettings(page).isVisible()) return;
  const sheet = page.getByRole("dialog");
  if (onPhone() && (await sheet.isVisible())) {
    await dismiss(page);
    await expect(sheet).toHaveCount(0);
  }
  await chooseInAppMenu(page, "Dictionaries");
  await expect(dictionarySettings(page)).toBeVisible();
}

/** The rows of all dictionaries in the settings. */
export const rows = (page: Page) =>
  dictionarySettings(page).getByRole("listitem");

/** The row of the dictionary with exactly this name. */
export const row = (page: Page, name: string) =>
  dictionarySettings(page).getByRole("group", { name, exact: true });

/** The button that picks new dictionaries. */
export const addButton = (page: Page) =>
  dictionarySettings(page).getByRole("button", { name: "Add dictionaries" });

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

/** A Word of one track on the screen. */
export const wordOf = (page: Page, track: 1 | 2, text: string) =>
  page.getByTestId(`track-${track}`).getByText(text, { exact: true });

/**
 * Closes what covers Track 1 on a phone, as its user has to: the dictionary
 * settings or the Subtitles menu. On a desktop the Words lie beside both.
 */
export async function uncoverVideo(page: Page) {
  if (!onPhone()) return;
  if (await dictionarySettings(page).isVisible())
    await closeDictionarySettings(page);
  const menu = page.getByRole("dialog", { name: "Subtitles" });
  if (await menu.isVisible()) {
    await dismiss(page);
    await expect(menu).toHaveCount(0);
  }
}

/** Clicks a Word of Track 1 and waits for its pop-up, which it returns. */
export async function clickWord(page: Page, word: string) {
  await uncoverVideo(page);
  await wordOf(page, 1, word).click();
  await expect(popUp(page, word)).toBeVisible();
  return popUp(page, word);
}

/**
 * Demands that the pop-up of a Word leaves the only Cue of its track in sight: on
 * a desktop it stands on the inner side of the Cue, on a phone below both tracks.
 */
export async function expectBesideCue(page: Page, word: string, track: 1 | 2) {
  const panel = await boxOf(popUp(page, word));
  const cue = await boxOf(page.getByTestId(`track-${track}`).locator("p"));
  if (track === 1 && !onPhone()) {
    expect(panel.bottom).toBeLessThanOrEqual(cue.y);
  } else {
    expect(panel.y).toBeGreaterThanOrEqual(cue.bottom);
  }
}

/** The dictionary Worker, which has started for certain after an import. */
export function dictionaryWorker(page: Page): Worker {
  const worker = page
    .workers()
    .find((one) => one.url().includes("/dictionary-worker-"));
  if (!worker) throw new Error("The page has no dictionary Worker.");
  return worker;
}

/** The lock that the Worker of the app's pool owner holds (DICT-2). */
const OWNER_LOCK = tabNames("quinoa-dictionaries").ownerLock;

/**
 * Whether the dictionary Worker of `page` owns the pool. The browser's own list
 * of locks says who holds it: the Worker takes a lock of its own for a moment to
 * learn which holder it is itself.
 */
export const ownsPool = (page: Page) =>
  dictionaryWorker(page).evaluate(async (ownerLock) => {
    const probe = crypto.randomUUID();
    return navigator.locks.request(probe, async () => {
      const { held = [] } = await navigator.locks.query();
      const self = held.find(({ name }) => name === probe)?.clientId;
      return held.some(
        ({ name, clientId }) => name === ownerLock && clientId === self,
      );
    });
  }, OWNER_LOCK);

/** What `openWithText` and `openDictionarySettings` show; every part has a default. */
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

/** The same, and opens the dictionary settings. */
export async function openDictionarySettings(page: Page, shown: Shown = {}) {
  const dialog = await openWithText(page, shown);
  await showDictionarySettings(page);
  return dialog;
}
