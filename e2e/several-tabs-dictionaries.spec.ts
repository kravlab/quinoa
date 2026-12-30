// The Dictionary list in two pages of one context on the production build: what one
// page changes shows in the dictionary settings and the Translation pop-up of the
// other, and neither is ever reloaded (QA-18, STORE-23, DICT-33, POP-27).
import type { BrowserContext, Page } from "@playwright/test";

import {
  addButton,
  clickWord,
  COMPRESSED,
  enabledButton,
  fixtureFiles,
  htmlDictionaryFiles,
  importDictionaries,
  openDictionarySettings,
  otherNotices,
  ownsPool,
  PLAIN,
  row,
  rows,
  showDictionarySettings,
  slowDictionaryFiles,
  TYPED,
} from "./fixtures/dictionaries.ts";
import type { TestFile } from "./fixtures/file-dialog.ts";
import { expect, test } from "./fixtures/test.ts";

/**
 * A Cue with a Word that only the typed fixture has, "bell", and two that only the
 * others have.
 */
const TEXT = "The bell, the cat and the dog";

/** Demands exactly these rows in the open dictionary settings, in this order. */
async function expectRows(page: Page, ...booknames: string[]) {
  await expect(rows(page)).toContainText(booknames);
  // Which other rows would not keep from passing.
  await expect(rows(page)).toHaveCount(booknames.length);
}

/**
 * Imports `files` in `owner`, which then owns the pool, and opens a second page
 * beside it. Both show the dictionary settings with these booknames.
 */
async function openTwoPages(
  owner: Page,
  context: BrowserContext,
  files: readonly TestFile[],
  ...booknames: string[]
) {
  const ownerDialog = await openDictionarySettings(owner, { text: TEXT });
  await importDictionaries(owner, ownerDialog, files, ...booknames);
  const second = await context.newPage();
  const secondDialog = await openDictionarySettings(second, {
    text: TEXT,
    video: "h264-aac",
  });
  await expectRows(second, ...booknames);
  expect(await ownsPool(owner), "the first page owns the pool").toBe(true);
  return { ownerDialog, second, secondDialog };
}

test("lists an import of the other page, which can be cancelled there, and gives an imported dictionary its Tab in the open pop-up", async ({
  page: owner,
  context,
}) => {
  const { ownerDialog, second, secondDialog } = await openTwoPages(
    owner,
    context,
    fixtureFiles("plain"),
    PLAIN,
  );
  await ownerDialog.willPick(...slowDictionaryFiles("Quinoa test: slow"));
  await addButton(owner).click();
  // The row has the name of its files until the import is done.
  const running = row(second, "made-up");
  await expect(running.getByRole("progressbar")).not.toHaveJSProperty(
    "value",
    0,
  );

  await running.getByRole("button", { name: "Cancel" }).click();

  await expectRows(second, PLAIN);
  await expectRows(owner, PLAIN);

  const cat = await clickWord(owner, "cat");
  await expect(cat.getByRole("tab")).toHaveText([PLAIN]);
  await importDictionaries(
    second,
    secondDialog,
    fixtureFiles("compressed"),
    COMPRESSED,
  );

  await expect(cat.getByRole("tab")).toHaveText([PLAIN, COMPRESSED]);
  await showDictionarySettings(owner);
  await expectRows(owner, PLAIN, COMPRESSED);
  await expect(otherNotices(owner)).toHaveCount(0);
  await expect(otherNotices(second)).toHaveCount(0);
});

test("loses the rows of what the other page removes, but keeps the article that is open until the next Word", async ({
  page: owner,
  context,
}) => {
  const { second } = await openTwoPages(
    owner,
    context,
    ["plain", "compressed", "typed"].flatMap(fixtureFiles),
    PLAIN,
    COMPRESSED,
    TYPED,
  );
  /** Removes a dictionary in the second page, which asks first. */
  const removeInSecond = async (bookname: string) => {
    const removed = row(second, bookname);
    await removed.getByRole("button", { name: "Remove", exact: true }).click();
    await removed.getByRole("button", { name: "Confirm remove" }).click();
    await expect(removed).toHaveCount(0);
  };
  const bell = await clickWord(owner, "bell");
  const article = bell.getByRole("article");
  await expect(article).toHaveText("/bel/A hollow thing that rings.");

  await removeInSecond(TYPED);
  await removeInSecond(PLAIN);

  // The Tab of the second removal had nothing for the Word and goes, which shows
  // that the first one has arrived as well.
  await expect(bell.getByRole("tab")).toHaveText([COMPRESSED, TYPED]);
  await expect(article).toHaveText("/bel/A hollow thing that rings.");
  await showDictionarySettings(owner);
  await expectRows(owner, COMPRESSED);

  const cat = await clickWord(owner, "cat");
  await expect(cat.getByRole("tab")).toHaveText([COMPRESSED]);
  await expect(otherNotices(owner)).toHaveCount(0);
  await expect(otherNotices(second)).toHaveCount(0);
});

test("has a dictionary that the other page replaces once, in its place, with the new article for the next Word", async ({
  page: owner,
  context,
}) => {
  const bookname = "Quinoa test: editions";
  /** The files of the dictionary, whose articles are all this text. */
  const edition = (text: string) =>
    htmlDictionaryFiles(bookname, {
      cat: `<p>${text}</p>`,
      dog: `<p>${text}</p>`,
    });
  const { ownerDialog, second } = await openTwoPages(
    owner,
    context,
    [...edition("The first edition."), ...fixtureFiles("plain")],
    bookname,
    PLAIN,
  );
  const cat = await clickWord(second, "cat");
  await expect(cat.getByRole("article")).toHaveText("The first edition.");

  // They are imported one after another, so the new edition is there by the time
  // the other dictionary is.
  await importDictionaries(
    owner,
    ownerDialog,
    [...edition("The second edition."), ...fixtureFiles("compressed")],
    COMPRESSED,
  );

  await expect(cat.getByRole("tab")).toHaveText([bookname, PLAIN, COMPRESSED]);
  await expect(cat.getByRole("article")).toHaveText("The first edition.");
  const dog = await clickWord(second, "dog");
  await expect(dog.getByRole("tab")).toHaveText([bookname, PLAIN, COMPRESSED]);
  await expect(dog.getByRole("article")).toHaveText("The second edition.");
  await showDictionarySettings(second);
  await expectRows(second, bookname, PLAIN, COMPRESSED);
  await expect(otherNotices(owner)).toHaveCount(0);
  await expect(otherNotices(second)).toHaveCount(0);
});

test("shows the order of the other page and what that enables or disables, also in the open pop-up", async ({
  page: owner,
  context,
}) => {
  const { second } = await openTwoPages(
    owner,
    context,
    ["plain", "compressed", "typed"].flatMap(fixtureFiles),
    PLAIN,
    COMPRESSED,
    TYPED,
  );
  const bell = await clickWord(second, "bell");
  await expect(bell.getByRole("tab")).toHaveText([PLAIN, COMPRESSED, TYPED]);

  await enabledButton(owner, COMPRESSED).click();

  // It had nothing for the Word, so its Tab does not stay (POP-27).
  await expect(bell.getByRole("tab")).toHaveText([PLAIN, TYPED]);

  // Past the disabled one, which has a place too, and then past the first.
  const up = row(owner, TYPED).getByRole("button", { name: "Move up" });
  await up.click();
  await up.click();

  await expect(bell.getByRole("tab")).toHaveText([TYPED, PLAIN]);
  await showDictionarySettings(second);
  await expectRows(second, TYPED, PLAIN, COMPRESSED);
  const enabled = enabledButton(second, COMPRESSED);
  await expect(enabled).toHaveAttribute("aria-pressed", "false");

  const cat = await clickWord(owner, "cat");
  await expect(cat.getByRole("tab")).toHaveText([TYPED, PLAIN]);
  await enabled.click();

  await expect(cat.getByRole("tab")).toHaveText([TYPED, PLAIN, COMPRESSED]);
  await showDictionarySettings(owner);
  await expect(enabledButton(owner, COMPRESSED)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(otherNotices(owner)).toHaveCount(0);
  await expect(otherNotices(second)).toHaveCount(0);
});
